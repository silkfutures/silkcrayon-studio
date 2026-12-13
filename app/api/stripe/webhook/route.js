import {autoReceipt} from '../../../../lib/receipts';
import {sessionPrice} from '../../../../lib/sessionPrice';
import {hasSessionStarted,pastSessionEmail} from '../../../../lib/pastBookings';
import { NextResponse, after } from "next/server";
import { getStripe } from "../../../../lib/stripe";
import { getAdminDb } from "../../../../lib/supabase";
import { notifyAssignedEngineer, sendLoggedNotification, sendStaffLoggedNotification, confirmationEmail, newBookingOwnerEmail, ownerEmails, packagePurchaseEmail, mixMasterPurchaseEmail, sendEmail } from "../../../../lib/notifications";
import { newToken, tokenHash } from "../../../../lib/customerAuth";
import { sendLoggedSms } from "../../../../lib/sms";
import { getStudioSettings } from "../../../../lib/studioSettings";
import { ensureDryHireIdRequest } from "../../../../lib/dryHireId";
import { ensureCallPrep } from "../../../../lib/callPrep";
import { syncConnectAccount, processDuePayouts } from "../../../../lib/engineerPayouts";
import { onStudioPaymentPaid } from "../../../../lib/projectInvoices";
import { onInvoiceCheckoutPaid } from "../../../../lib/invoices";

function canonicalBase(){
 const configured=String(process.env.NEXT_PUBLIC_SITE_URL||'').trim().replace(/\/$/,'');
 if(!configured||/silkcrayon-studio\.vercel\.app/i.test(configured))return 'https://silkcrayon.com';
 return configured;
}

export async function POST(request) {
  try {
    const stripe = getStripe();
    const signature = request.headers.get("stripe-signature");
    const secret = process.env.STRIPE_WEBHOOK_SECRET;
    if (!signature || !secret) return new NextResponse("Webhook not configured", { status: 400 });
    const raw = await request.text();
    // Connected-account events (engineer payout setup) may arrive on a separate Connect endpoint with its own secret.
    let event;
    try { event = stripe.webhooks.constructEvent(raw, signature, secret); }
    catch (err) { if (!process.env.STRIPE_CONNECT_WEBHOOK_SECRET) throw err; event = stripe.webhooks.constructEvent(raw, signature, process.env.STRIPE_CONNECT_WEBHOOK_SECRET); }
    const db = getAdminDb();
    async function invoiceFields(session){
      if(!session.invoice) return {};
      try{
        const inv=await stripe.invoices.retrieve(typeof session.invoice==='string'?session.invoice:session.invoice.id);
        return {stripe_invoice_id:inv.id,stripe_invoice_number:inv.number||null,stripe_invoice_url:inv.hosted_invoice_url||null,stripe_invoice_pdf:inv.invoice_pdf||null};
      }catch{return {stripe_invoice_id:typeof session.invoice==='string'?session.invoice:session.invoice?.id||null};}
    }

    if (event.type === "checkout.session.completed" || event.type === "checkout.session.async_payment_succeeded") {
      const session = event.data.object;
      // General invoices (Invoicing) are handled on their own and never touch booking checkout logic.
      if (session.metadata?.invoice_id) {
        if (session.payment_status === 'paid') await onInvoiceCheckoutPaid(db, session);
        return NextResponse.json({ received: true });
      }
      if(session.metadata?.mix_extra_revision_order_id&&session.payment_status==='paid'){
        const {data:order}=await db.from('mix_extra_revision_orders').select('amount_pence').eq('id',session.metadata.mix_extra_revision_order_id).maybeSingle();
        if(order&&Number(session.amount_total)===Number(order.amount_pence)){
          const {error}=await db.rpc('fulfil_mix_extra_revision',{p_order_id:session.metadata.mix_extra_revision_order_id,p_session_id:session.id,p_amount:Number(session.amount_total)});
          if(error)throw error;
        }
        return NextResponse.json({received:true});
      }
      const mixJobId = session.metadata?.mix_job_id;
      if(mixJobId&&session.payment_status==='paid'){
        const {data:mix}=await db.from('mix_jobs').select('*,customers(*)').eq('id',mixJobId).maybeSingle();
        if(mix&&Number(mix.paid_amount_pence||0)<Number(mix.quoted_amount_pence||0)){
          const paidAt=new Date().toISOString(),reference=typeof session.payment_intent==='string'?session.payment_intent:session.id;
          await db.from('mix_jobs').update({paid_amount_pence:mix.quoted_amount_pence,paid_at:paidAt,stripe_payment_intent_id:typeof session.payment_intent==='string'?session.payment_intent:null,payment_method:'stripe',payment_reference:reference,status:'ready_to_start',updated_at:paidAt}).eq('id',mixJobId);
          await db.from('mix_activity').insert({mix_job_id:mixJobId,event_type:'payment_received',channel:'stripe',status:'paid',detail:`Full payment confirmed: £${(Number(mix.quoted_amount_pence)/100).toFixed(2)}. Job activated.`,provider_reference:reference});
          if(session.currency==='gbp'&&Number(session.amount_total)===Number(mix.quoted_amount_pence)-Number(mix.paid_amount_pence||0))await autoReceipt(db,'mix_job',mixJobId);
          if(mix.customers?.email)await sendEmail({to:mix.customers.email,subject:`Payment received — ${mix.track_title}`,html:`<div style="font-family:Arial;background:#08070a;color:#fff;padding:32px"><h1>Your mix is in the queue.</h1><p>Payment is confirmed for <b>${mix.track_title}</b>.</p><p><a style="color:#C394FF" href="${canonicalBase()}/account/mixes/${mix.id}">Open your mix →</a></p></div>`});
        }
      }
      const studioPaymentId = session.metadata?.studio_payment_id;
      if (studioPaymentId) {
        const { data: payment, error: pe } = await db.from('studio_payments').select('*').eq('id', studioPaymentId).maybeSingle();
        if (pe) throw pe;
        if (payment) {
          const inv=await invoiceFields(session);
          const isPaid=session.payment_status==='paid';
          if (payment.payment_category === 'price_adjustment') {
            if (isPaid) {
              const {error} = await db.rpc('record_revised_session_balance', {
                p_payment: studioPaymentId, p_checkout: session.id,
                p_intent: typeof session.payment_intent === 'string' ? session.payment_intent : null,
                p_amount: session.amount_total, p_invoice: inv,
              });
              if (error) throw error;
              if(payment.status==='pending'&&Number(session.amount_total)===Number(payment.amount_pence)&&session.currency==='gbp')await autoReceipt(db,'studio_payment',payment.id);
            }
            return NextResponse.json({received: true});
          }
          const hours=Number(payment.hours_credit||0);
          if(isPaid && hours>0){
            // Fulfilment is idempotent: payment_id has a unique index in V20.2.5 SQL.
            const {error:creditError}=await db.from('credit_ledger').insert({
              customer_id:payment.customer_id,payment_id:payment.id,hours_delta:hours,
              note:payment.description,created_by_user_id:payment.created_by_user_id
            });
            if(creditError && creditError.code!=='23505') throw creditError;
          }
          if(isPaid && ['studio_pass','relaunch40'].includes(session.metadata?.payment_kind)){
            const {error:passError}=await db.from('studio_pass_purchases').upsert({payment_id:payment.id,customer_id:payment.customer_id,hours_purchased:hours,purchased_at:new Date(session.created*1000).toISOString(),expires_at:session.metadata?.payment_kind==='relaunch40'?'2026-12-01T00:00:00Z':new Date((session.created+30*86400)*1000).toISOString()},{onConflict:'payment_id'});
            if(passError)throw passError;
          }
          const {error:updateError}=await db.from('studio_payments').update({
            status:isPaid?'paid':'pending',
            stripe_payment_intent_id:typeof session.payment_intent==='string'?session.payment_intent:null,
            paid_at:isPaid?(payment.paid_at||new Date().toISOString()):null,
            updated_at:new Date().toISOString(),...inv
          }).eq('id',studioPaymentId);
          if(updateError) throw updateError;
          if(isPaid){try{await onStudioPaymentPaid(db,{paymentId:payment.id,session});}catch(invoiceError){console.error('Project invoice update failed',invoiceError?.message||invoiceError);}}
          if(isPaid&&payment.booking_id){
            const {error:bookingPayError}=await db.from('bookings').update({
              payment_status:'paid',payment_method:'stripe',amount_paid_pence:payment.amount_pence,
              stripe_payment_intent_id:typeof session.payment_intent==='string'?session.payment_intent:null,
              stripe_checkout_session_id:session.id,hold_expires_at:null,updated_at:new Date().toISOString(),...inv
            }).eq('id',payment.booking_id);
            if(bookingPayError)throw bookingPayError;
            const {data:confirmedBooking,error:confirmedError}=await db.from('bookings').select('*,customers(*)').eq('id',payment.booking_id).single();
            if(confirmedError)throw confirmedError;
            if(confirmedBooking&&hasSessionStarted(confirmedBooking)){
              if(confirmedBooking.customers?.email)await sendLoggedNotification({booking:confirmedBooking,customer:confirmedBooking.customers,type:'past_session_payment_received',...pastSessionEmail(confirmedBooking,confirmedBooking.customers,{paid:true,paymentLabel:`£${(Number(payment.amount_pence)/100).toFixed(2)} received`})});
            }else if(confirmedBooking){
              await notifyAssignedEngineer(confirmedBooking);
              if(confirmedBooking.customers?.email)await sendLoggedNotification({booking:confirmedBooking,customer:confirmedBooking.customers,type:'booking_confirmation',...confirmationEmail(confirmedBooking,confirmedBooking.customers)});
            }
          }
          if(isPaid && payment.status!=='paid'){
            if(!payment.booking_id&&payment.status==='pending'&&session.currency==='gbp'&&Number(session.amount_total)===Number(payment.amount_pence))await autoReceipt(db,'studio_payment',payment.id);
            const {data:customer}=await db.from('customers').select('*').eq('id',payment.customer_id).maybeSingle();
            if(hours>0&&customer?.email){
              if(payment.kind==='gift'){
                const giftMessage=String(session.metadata?.gift_message||'').trim();
                const buyerName=String(session.metadata?.buyer_name||'Someone').trim();
                const buyerEmail=String(session.customer_details?.email||session.customer_email||'').trim().toLowerCase();
                const recipientName=String(session.metadata?.recipient_name||customer.full_name||'the recipient').trim();
                const safeGift=giftMessage.replace(/[<>&]/g,'');
                await sendEmail({to:customer.email,subject:`You’ve been gifted ${hours} Silkcrayon studio hour${hours===1?'':'s'}`,html:`<div style="font-family:Arial;background:#08070a;color:#fff;padding:32px"><div style="max-width:620px;margin:auto;border:1px solid #3d3150;padding:30px"><div style="color:#C394FF;letter-spacing:3px;font-size:11px">SILKCRAYON STUDIOS</div><h1>Studio time, gifted.</h1><p style="color:#c8c1cc;line-height:1.7">${buyerName} has gifted you <b>${hours} studio hour${hours===1?'':'s'}</b> at Silkcrayon Studios in Cardiff Bay.</p>${safeGift?`<p style="padding:16px;border-left:2px solid #C394FF;color:#fff">${safeGift}</p>`:''}<p style="color:#c8c1cc">No date has been chosen for you. Your hours are saved to <b>${customer.email}</b>. Open My Studio whenever you’re ready to choose an available session.</p><p><a href="${canonicalBase()}/account/login" style="display:inline-block;background:#C394FF;color:#09050d;padding:14px 20px;text-decoration:none;font-weight:800">OPEN MY STUDIO →</a></p></div></div>`});
                if(buyerEmail&&buyerEmail!==String(customer.email||'').toLowerCase())await sendEmail({to:buyerEmail,subject:`Your ${hours}-hour Silkcrayon gift for ${recipientName} is confirmed`,html:`<div style="font-family:Arial;background:#08070a;color:#fff;padding:32px"><div style="max-width:620px;margin:auto;border:1px solid #3d3150;padding:30px"><div style="color:#C394FF;letter-spacing:3px;font-size:11px">SILKCRAYON STUDIOS</div><h1>Your gift is ready.</h1><p style="color:#c8c1cc;line-height:1.7">Payment is complete for <b>${hours} studio hour${hours===1?'':'s'}</b> for ${recipientName}.</p><p style="color:#c8c1cc;line-height:1.7">We’ve emailed the recipient with instructions to open My Studio and choose their own session date. No date is required at purchase.</p><p style="color:#8f8894;font-size:12px">Paid: £${(Number(payment.amount_pence||0)/100).toFixed(2)}</p></div></div>`});
              }else{const msg=packagePurchaseEmail(payment,customer);await sendEmail({to:customer.email,...msg});}
            }
            if(payment.kind==='mix_master'&&customer?.email){const pricing=await getStudioSettings();const msg=mixMasterPurchaseEmail(payment,customer,pricing);await sendEmail({to:customer.email,...msg});}
          }
        }
      } else {
        const id = session.metadata?.booking_id || session.client_reference_id;
        if (id) {
          const inv=await invoiceFields(session); await db.from("bookings").update({ status: "confirmed", payment_status: session.payment_status === "paid" ? "paid" : "unpaid", amount_paid_pence: session.payment_status === "paid" ? Number(session.amount_total||0) : 0, stripe_payment_intent_id: typeof session.payment_intent === "string" ? session.payment_intent : null, hold_expires_at: null, updated_at: new Date().toISOString(), ...inv }).eq("id", id);
          if (session.payment_status === "paid") {
            // Stripe is the source of truth; never trust a browser-submitted paid event.
            // Ignore analytics failures so paid bookings and customer notifications continue.
            const visitorId=String(session.metadata?.analytics_visitor_id||'').slice(0,100);
            if(/^[a-zA-Z0-9_-]{12,100}$/.test(visitorId)){
              try{
                const {error:trackError}=await db.from('booking_funnel_events').insert({
                  event_name:'booking_paid',visitor_id:visitorId,booking_id:id,
                  service_slug:String(session.metadata?.service_slug||'').slice(0,60)||null
                });
                if(trackError&&trackError.code!=='23505')console.error('Paid conversion event failed',trackError.message);
              }catch(error){console.error('Paid conversion event failed',error?.message||error);}
            }
            if(session.metadata?.email_signup_discount_applied==='true'){
              const {data:bookCustomer}=await db.from("bookings").select("customer_id,customers(email)").eq("id",id).maybeSingle();
              if(bookCustomer?.customer_id)await db.from("customers").update({email_signup_discount_available:false,email_signup_discount_used_at:new Date().toISOString()}).eq("id",bookCustomer.customer_id);
              if(bookCustomer?.customers?.email)await db.from("crm_contacts").update({email_signup_discount_available:false,email_signup_discount_used_at:new Date().toISOString(),updated_at:new Date().toISOString()}).eq("email",String(bookCustomer.customers.email).toLowerCase());
            }
            const { data: booking } = await db.from("bookings").select("*,customers(*)").eq("id", id).maybeSingle();
            if(booking){await notifyAssignedEngineer(booking);after(()=>ensureCallPrep({sourceType:'booking',sourceId:booking.id}).catch(error=>console.error('Automatic booking call prep failed',error?.message||error)));const {data:history=[]}=await db.from("bookings").select("id,amount_pence,original_amount_pence,amount_paid_pence,refunded_amount_pence,payment_status,payment_method,project_id").eq("customer_id",booking.customer_id).in("status",["confirmed","completed"]);const paid=(history||[]).filter(x=>x.payment_status==="paid");const stats={firstTime:paid.length<=1,bookingCount:paid.length,lifetimeSpendPence:(history||[]).reduce((n,x)=>n+sessionPrice(x).received,0)};if(booking.customers?.email){let portalUrl=null;try{const token=newToken(),expires=new Date(Date.now()+7*24*60*60*1000).toISOString();const {error:tokenError}=await db.from('customer_access_tokens').insert({customer_id:booking.customer_id,token_hash:tokenHash(token),expires_at:expires});if(!tokenError)portalUrl=`${canonicalBase()}/account/access?token=${encodeURIComponent(token)}`;}catch{}let engineer=null;if(booking.engineer_user_id){const {data:e}=await db.from('staff_profiles').select('user_id,full_name,engineer_name,phone,photo_url,email').eq('user_id',booking.engineer_user_id).maybeSingle();engineer=e||null;}const msg=confirmationEmail(booking,booking.customers,{firstTime:stats.firstTime,portalUrl,engineer});await sendLoggedNotification({booking,customer:booking.customers,type:"booking_confirmation",...msg});if(booking.sms_reminder_consent&&booking.customers.phone){await sendLoggedSms({booking,customer:booking.customers,type:"booking_confirmation_sms",body:booking.service_slug==='dry-hire'?`Silkcrayon: your Dry Hire is booked for ${booking.booking_date} at ${String(booking.start_time).slice(0,5)}. No Silkcrayon engineer is included. If ID verification is still needed, a secure ID-check link will follow.`:`Silkcrayon Studios: you're booked for ${booking.service_name} on ${booking.booking_date} at ${String(booking.start_time).slice(0,5)}. We'll send you a reminder before your session.${portalUrl?` My Studio: ${portalUrl}`:''}`});}}const owners=await ownerEmails();const msg=newBookingOwnerEmail(booking,booking.customers||{},stats);for(const email of owners)await sendStaffLoggedNotification({booking,type:'owner_new_booking',to:email,...msg});if(booking.service_slug==='dry-hire'&&booking.customers){try{await ensureDryHireIdRequest({booking,customer:booking.customers,source:'stripe_booking'});}catch(idError){console.error('Dry Hire ID request failed after Stripe booking',idError?.message||idError);}}}
          }
        }
      }
    }

    if (event.type === "account.updated") {
      const staff = await syncConnectAccount(db, event.data.object);
      if (staff && event.data.object?.capabilities?.transfers === 'active') after(() => processDuePayouts(getAdminDb(), { limit: 10 }).catch(e => console.error('Payout runner failed', e?.message || e)));
    }

    if (event.type === "checkout.session.expired") {
      const session = event.data.object;
      const studioPaymentId = session.metadata?.studio_payment_id;
      if (studioPaymentId) await db.from('studio_payments').update({status:'expired',updated_at:new Date().toISOString()}).eq('id',studioPaymentId).eq('status','pending');
      else { const id = session.metadata?.booking_id || session.client_reference_id; if (id) await db.from("bookings").update({ status: "cancelled", hold_expires_at: null, updated_at: new Date().toISOString() }).eq("id", id).eq("status", "pending").eq("stripe_checkout_session_id",session.id).is("price_revision_id",null).lte("hold_expires_at",new Date().toISOString()); }
    }
    return NextResponse.json({ received: true });
  } catch (e) { return new NextResponse(`Webhook error: ${e.message}`, { status: 400 }); }
}
