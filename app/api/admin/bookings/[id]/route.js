import {expireSessionCheckout} from '../../../../../lib/sessionCheckout';
import {sendLoggedNotification} from '../../../../../lib/notifications';
import { NextResponse } from 'next/server';
import { getAdminDb } from '../../../../../lib/supabase';
import { getStaffContext } from '../../../../../lib/auth';
import { engineerAssignedEmail, sendStaffLoggedNotification, staffEmail, sendEmail } from '../../../../../lib/notifications';
import { getStripe } from '../../../../../lib/stripe';
import { recordBookingEvent } from '../../../../../lib/bookingEvents';
import {formatUkDate} from '../../../../../lib/dates';
import {sendSms} from '../../../../../lib/sms';
import {escapeHtml} from '../../../../../lib/escapeHtml';
import {closeDryHireIdCheck} from '../../../../../lib/dryHireId';
import {cancelOpenOffers} from '../../../../../lib/engineerOffers';
import {engineerRateFor,feeFor} from '../../../../../lib/engineerWorkRules';
async function remainingOriginalCardPence(stripe, booking){
 if(!booking.price_revision_id)return Math.max(0,Number(booking.amount_pence||0)-Number(booking.refunded_amount_pence||0));
 const intent=await stripe.paymentIntents.retrieve(booking.stripe_payment_intent_id,{expand:['latest_charge']});
 const charge=intent.latest_charge;
 if(!charge||typeof charge==='string')throw new Error('Could not verify the original card charge.');
 return Math.max(0,Math.min(
  Number(charge.amount_captured||0)-Number(charge.amount_refunded||0),
  Number(booking.amount_paid_pence||0)-Number(booking.refunded_amount_pence||0)
 ));
}
export async function PATCH(request,{params}){try{const ctx=await getStaffContext();if(!ctx||!['owner','engineer'].includes(ctx.profile.role))return NextResponse.json({error:'Staff access required.'},{status:403});const {id}=await params;const body=await request.json();if(ctx.profile.role==='engineer'&&(!body.ownerReschedule||Object.keys(body).some(key=>key!=='ownerReschedule')))return NextResponse.json({error:'Engineers may only reschedule their assigned sessions.'},{status:403});const patch={updated_at:new Date().toISOString()};let assigned=null;if(body.status){const allowed=['pending','confirmed','cancelled','completed','no_show'];if(!allowed.includes(body.status))return NextResponse.json({error:'Invalid status'},{status:400});patch.status=body.status;if(['cancelled','no_show','completed'].includes(body.status))await cancelOpenOffers(getAdminDb(),id,'Booking status changed');}if('internalNotes' in body)patch.internal_notes=body.internalNotes||null;if('engineerUserId' in body){if(body.engineerUserId){const db=getAdminDb();const {data:eng,error:ee}=await db.from('staff_profiles').select('user_id,full_name,engineer_name,active,role,engineer_pay_hourly_pence,engineer_supported_pay_hourly_pence').eq('user_id',body.engineerUserId).single();if(ee||!eng||!eng.active||!['engineer','owner'].includes(eng.role))return NextResponse.json({error:'Engineer not found or inactive.'},{status:400});const {data:current}=await db.from('bookings').select('id,supported_artist_id,duration_minutes,engineer_user_id,engineer_fee_pence,engineer_pay_hourly_pence').eq('id',id).single();patch.engineer_user_id=eng.user_id;patch.assigned_engineer=eng.engineer_name||eng.full_name;patch.engineer_offer_status='assigned';if(current?.engineer_user_id!==eng.user_id||current?.engineer_fee_pence==null){const rate=engineerRateFor(eng,current);patch.engineer_pay_hourly_pence=rate;patch.engineer_fee_pence=feeFor(rate,current?.duration_minutes);patch.engineer_fee_flat=false;}assigned=eng;await cancelOpenOffers(db,id,`Assigned directly to ${patch.assigned_engineer}`);}else{patch.engineer_user_id=null;patch.assigned_engineer=null;patch.engineer_offer_status=null;patch.engineer_accepted_at=null;patch.engineer_pay_hourly_pence=null;patch.engineer_fee_pence=null;patch.engineer_fee_flat=false;}}
 const db=getAdminDb();
 if(body.ownerReschedule){
   const b=body.ownerReschedule||{},date=String(b.date||''),start=String(b.start||'').slice(0,5),note=String(b.note||'').trim().slice(0,500)||null;
   if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!/^\d{2}:\d{2}$/.test(start))return NextResponse.json({error:'Choose a valid new date and time.'},{status:400});
   const {data:current,error:ce}=await db.from('bookings').select('*,customers(*)').eq('id',id).single();if(ce)throw ce;
   if(ctx.profile.role==='engineer'&&current.engineer_user_id!==ctx.user.id)return NextResponse.json({error:'This session is not assigned to you.'},{status:403});
   if(!['pending','confirmed'].includes(current.status))return NextResponse.json({error:'Only upcoming active sessions can be rescheduled.'},{status:409});
   const [{data:existing=[],error:existingError},{data:blockouts=[],error:blockoutError}]=await Promise.all([db.from('bookings').select('booking_date,id,start_time,end_time,status,hold_expires_at').gte('booking_date',new Date(new Date(date+'T12:00:00Z').getTime()-86400000).toISOString().slice(0,10)).lte('booking_date',date).in('status',['pending','confirmed']),db.from('blockouts').select('start_time,end_time,ignored_service_slugs').eq('booking_date',date)]);
   if(existingError)throw existingError;if(blockoutError)throw blockoutError;
   const {generateSlots}=await import('../../../../../lib/availability'),now=new Date().toISOString(),live=existing.filter(x=>x.id!==id&&(x.status==='confirmed'||!x.hold_expires_at||x.hold_expires_at>now));
   const slot=generateSlots(date,current.duration_minutes,live,blockouts,current.service_slug).find(x=>x.start===start);if(!slot)return NextResponse.json({error:'That slot is no longer available.'},{status:409});
   if(current.booking_date===date&&String(current.start_time).slice(0,5)===slot.start)return NextResponse.json({error:'Choose a different date or time.'},{status:409});
   const oldDate=current.booking_date,oldStart=String(current.start_time).slice(0,5),oldEnd=String(current.end_time).slice(0,5),changedAt=new Date().toISOString();
   const {error:moveError}=await db.rpc('staff_reschedule_booking_locked',{p_booking_id:id,p_actor_id:ctx.user.id,p_date:date,p_start:slot.start,p_expected_updated_at:current.updated_at});
   if(moveError){if(/slot_unavailable|booking_changed|not_assigned|inactive_booking/.test(moveError.message))return NextResponse.json({error:'The session or slot changed. Refresh and choose an available time.'},{status:409});throw moveError;}
   const {data:updated,error:ue}=await db.from('bookings').select('*,customers(*)').eq('id',id).single();if(ue)throw ue;
   // Clearing a previous customer change-request is best-effort: older live schemas may not have every optional column.
   try{await db.from('bookings').update({change_requested_at:null,change_requested_date:null,change_requested_start:null,change_requested_end:null,change_request_status:null,change_request_resolved_at:changedAt}).eq('id',id)}catch{}
   await recordBookingEvent({db,booking:updated,eventType:'owner_rescheduled',reasonCode:ctx.profile.role==='engineer'?'engineer_change':'owner_change',note:[`${formatUkDate(oldDate)} ${oldStart}–${oldEnd} → ${formatUkDate(date)} ${slot.start}–${slot.end}`,note].filter(Boolean).join(' · '),ctx,snapshot:current});
   const artist=updated.customers?.artist_name||updated.customers?.full_name||'Artist',site=process.env.NEXT_PUBLIC_SITE_URL||'https://silkcrayon.com';
   const notifications={};
   if(updated.customers?.email)notifications.email=await sendEmail({to:updated.customers.email,subject:'Your Silkcrayon session has been rescheduled',html:`<div style="font-family:Arial;background:#08070a;color:#fff;padding:32px"><div style="max-width:620px;margin:auto;border:1px solid #3d3150;padding:30px"><div style="color:#C394FF;font-size:11px;letter-spacing:3px">SILKCRAYON STUDIOS</div><h1>Your session has moved.</h1><p style="color:#c8c1cc;line-height:1.7">Hi ${escapeHtml(artist)}, your <b>${escapeHtml(updated.service_name)}</b> session has been rescheduled to <b>${formatUkDate(date)} · ${slot.start}–${slot.end}</b>.</p>${note?`<p style="color:#c8c1cc">${escapeHtml(note)}</p>`:''}<p><a style="color:#C394FF" href="${site}/account">Open My Studio →</a></p></div></div>`});
   if(updated.customers?.phone)notifications.sms=await sendSms({to:updated.customers.phone,body:`Silkcrayon: your session has been rescheduled to ${formatUkDate(date)} at ${slot.start}–${slot.end}. See ${site}/account`});
   if(updated.engineer_user_id){const ee=await staffEmail(updated.engineer_user_id);if(ee)notifications.engineer=await sendEmail({to:ee,subject:`Session rescheduled — ${escapeHtml(artist)}`,html:`<div style="font-family:Arial;background:#08070a;color:#fff;padding:32px"><h1>Schedule updated.</h1><p>${escapeHtml(artist)}'s session is now <b>${formatUkDate(date)} · ${slot.start}–${slot.end}</b>.</p><p><a style="color:#C394FF" href="${site}/admin/engineer/session/${updated.id}">Open session →</a></p></div>`})}
   return NextResponse.json({ok:true,notifications,booking:ctx.profile.role==='owner'?updated:{id:updated.id,booking_date:updated.booking_date,start_time:updated.start_time,end_time:updated.end_time}});
 }
 if(body.manualPaymentStatus){
   const {data:current,error:ce}=await db.from('bookings').select('*,customers(*)').eq('id',id).single();if(ce)throw ce;
   if(current.price_revision_id){
     const method=String(body.manualPaymentMethod||'');
     if(body.manualPaymentStatus!=='paid'||!['bank_transfer','cash','other'].includes(method))return NextResponse.json({error:'Choose a payment method to record the revised balance.'},{status:400});
     const {data:pending,error:pe}=await db.from('studio_payments').select('id,stripe_checkout_session_id').eq('booking_id',id).eq('status','pending').eq('payment_category','price_adjustment').maybeSingle();
     if(pe)throw pe;
     if(pending&&(!pending.stripe_checkout_session_id||!await expireSessionCheckout(getStripe(),pending.stripe_checkout_session_id)))return NextResponse.json({error:'A Stripe payment or checkout is in progress. Refresh before recording this payment.'},{status:409});
     const {data:updated,error:ue}=await db.rpc('record_manual_revised_balance',{p_booking_id:id,p_actor:ctx.user.id,p_expected_updated_at:current.updated_at,p_method:method,p_expired_payment:pending?.id||null});
     if(ue?.code==='40001'||ue?.code==='22023')return NextResponse.json({error:'The balance has changed or is linked to an open invoice. Refresh and check the session.'},{status:409});
     if(ue)throw ue;
     const documentEmail=await sendLoggedNotification({booking:updated,customer:current.customers,type:'booking_payment_receipt',subject:'Your Silkcrayon payment receipt',html:'<p>Your session balance payment has been recorded. Your receipt is attached.</p>'});
     return NextResponse.json({ok:true,booking:updated,documentEmail});
   }
   if(current.stripe_payment_intent_id)return NextResponse.json({error:'Stripe-paid bookings must be managed through Stripe/refunds.'},{status:409});
   if(current.payment_method==='credits')return NextResponse.json({error:'Credit bookings cannot be manually marked paid/unpaid.'},{status:409});
   if(body.manualPaymentStatus==='paid'){
     if(['paid','part_refunded'].includes(current.payment_status))return NextResponse.json({error:'This booking is already paid.'},{status:409});
     const method=String(body.manualPaymentMethod||'');
     if(!['bank_transfer','cash','other'].includes(method))return NextResponse.json({error:'Choose bank transfer, cash or other.'},{status:400});
     const now=new Date().toISOString(),alreadyPaid=Math.max(0,Number(current.amount_paid_pence||0)),total=Math.max(0,Number(current.amount_pence||0)),remaining=Math.max(0,total-alreadyPaid);
     const {data:updated,error:ue}=await db.from('bookings').update({payment_status:'paid',payment_method:method,amount_paid_pence:total,balance_reminder_sent_at:now,updated_at:now}).eq('id',id).select('*,customers(*)').single();if(ue)throw ue;
     if(alreadyPaid>0&&remaining>0){
       const {error:balanceError}=await db.from('studio_payments').insert({customer_id:current.customer_id,booking_id:id,created_by_user_id:ctx.user.id,created_by_name:ctx.profile.full_name,kind:'session',description:`Remaining balance · ${current.service_name} · ${formatUkDate(current.booking_date)} ${String(current.start_time).slice(0,5)}`,amount_pence:remaining,list_amount_pence:remaining,hours_credit:0,session_hours:0,status:'paid',paid_at:now,payment_method:method,payment_category:'balance',discount_code:'none',discount_percent:0,discount_amount_pence:0});
       if(balanceError)throw balanceError;
     }
     await recordBookingEvent({db,booking:updated,eventType:'payment_marked_paid',reasonCode:method,note:alreadyPaid>0?`Remaining balance recorded · £${(remaining/100).toFixed(2)} · total £${(total/100).toFixed(2)} paid`:`Manually marked paid · £${(total/100).toFixed(2)}`,ctx,snapshot:current});
     const documentEmail=await sendLoggedNotification({booking:updated,customer:updated.customers,type:'booking_payment_receipt',subject:'Your Silkcrayon payment receipt',html:'<p>Your session payment has been recorded. Your invoice / receipt is attached.</p>'});
     return NextResponse.json({ok:true,booking:updated,documentEmail});
   }
   if(body.manualPaymentStatus==='unpaid'){
     if(current.payment_status!=='paid')return NextResponse.json({error:'This booking is not currently marked paid.'},{status:409});
     const oldMethod=current.payment_method;
     const {data:updated,error:ue}=await db.from('bookings').update({payment_status:'unpaid',payment_method:'manual_voided',amount_paid_pence:0,updated_at:new Date().toISOString()}).eq('id',id).select('*,customers(*)').single();if(ue)throw ue;
     const correctionReason=String(body.correctionReason||'Owner correction').trim().slice(0,240);
     await recordBookingEvent({db,booking:updated,eventType:'payment_marked_unpaid',reasonCode:'owner_correction',note:`Manual payment reversed · previous method ${oldMethod||'unknown'} · ${correctionReason}`,ctx,snapshot:current});
     return NextResponse.json({ok:true,booking:updated});
   }
   return NextResponse.json({error:'Invalid manual payment status.'},{status:400});
 }
 if(body.refund){
   const {data:current,error:ce}=await db.from('bookings').select('*,customers(*)').eq('id',id).single();if(ce)throw ce;
   if(!current.stripe_payment_intent_id)return NextResponse.json({error:'No Stripe payment is attached to this booking.'},{status:409});
   if(!['paid','part_refunded'].includes(current.payment_status))return NextResponse.json({error:'This booking is not currently refundable.'},{status:409});
   const stripe=getStripe();
   const remaining=await remainingOriginalCardPence(stripe,current);
   const amount=body.amountPence?Math.round(Number(body.amountPence)):remaining;
   if(!amount||amount<1||amount>remaining)return NextResponse.json({error:'Invalid refund amount.'},{status:400});
   const internalReason=String(body.refundReason||'other').slice(0,80),refundNote=String(body.refundNote||'').trim().slice(0,500)||null;
   const allowedReasons=['customer_cancelled','studio_cancelled','duplicate','booking_error','goodwill','service_issue','other'];
   if(!allowedReasons.includes(internalReason))return NextResponse.json({error:'Choose a valid refund reason.'},{status:400});
   const stripeReason=internalReason==='duplicate'?'duplicate':'requested_by_customer';
   const idem=`silkcrayon-refund-${id}-${Number(current.refunded_amount_pence||0)}-${amount}`;
   const refund=await stripe.refunds.create({payment_intent:current.stripe_payment_intent_id,amount,reason:stripeReason,metadata:{booking_id:id,internal_reason:internalReason}},{idempotencyKey:idem});
   const {data:applied,error:ae}=await db.rpc('apply_booking_refund',{p_booking_id:id,p_stripe_refund_id:refund.id,p_amount_pence:amount});if(ae)throw ae;
   const {data:updated,error:ue}=await db.from('bookings').select('*,customers(*)').eq('id',id).single();if(ue)throw ue;
   await recordBookingEvent({db,booking:updated,eventType:'refund_issued',reasonCode:internalReason,note:[`Refund £${(amount/100).toFixed(2)}`,refundNote].filter(Boolean).join(' · '),ctx});
   const notifications={};
   if(updated.customers?.email)notifications.email=await sendEmail({to:updated.customers.email,subject:`Refund issued — ${updated.service_name}`,html:`<div style="font-family:Arial;background:#08070a;color:#fff;padding:32px"><div style="max-width:620px;margin:auto;border:1px solid #3d3150;padding:30px"><div style="color:#C394FF;font-size:11px;letter-spacing:3px">SILKCRAYON STUDIOS</div><h1>Refund issued.</h1><p style="color:#c8c1cc">We’ve issued a refund of <b>£${(amount/100).toFixed(2)}</b> for your ${updated.service_name} booking. The time it takes to appear depends on your bank or card issuer.</p></div></div>`});
   return NextResponse.json({ok:true,refundId:refund.id,status:refund.status,booking:updated});
 }
 if(body.cancellationRequestDecision){
   const {data:current,error:ce}=await db.from('bookings').select('*,customers(*)').eq('id',id).single();if(ce)throw ce;
   if(!current.cancellation_requested_at)return NextResponse.json({error:'No pending cancellation request.'},{status:409});
   const decision=body.cancellationRequestDecision;
   const outcome=String(body.cancellationOutcome||'none');
   const note=String(body.cancellationNote||current.cancellation_request_note||'').trim().slice(0,500)||null;
   const artist=current.customers?.artist_name||current.customers?.full_name||'Artist';
   const site=process.env.NEXT_PUBLIC_SITE_URL||'https://silkcrayon-studio.vercel.app';

   if(decision==='decline'){
     const {data:kept,error:de}=await db.from('bookings').update({
       cancellation_requested_at:null,cancellation_request_note:null,updated_at:new Date().toISOString()
     }).eq('id',id).select('*,customers(*)').single();if(de)throw de;
     await recordBookingEvent({db,booking:kept,eventType:'cancellation_request_declined',reasonCode:'owner_declined',note,ctx,snapshot:current});
     if(kept.customers?.email)await sendEmail({to:kept.customers.email,subject:'Your Silkcrayon cancellation request',html:`<div style="font-family:Arial;background:#08070a;color:#fff;padding:32px"><div style="max-width:620px;margin:auto;border:1px solid #3d3150;padding:30px"><div style="color:#C394FF;letter-spacing:3px;font-size:11px">SILKCRAYON STUDIOS</div><h1>Your session remains booked.</h1><p style="color:#c8c1cc">Hi ${artist}, we couldn’t approve your cancellation request this time. Your session remains confirmed for <b>${kept.booking_date} at ${String(kept.start_time).slice(0,5)}</b>.</p>${note?`<p style="color:#c8c1cc">${note}</p>`:''}<p><a style="color:#C394FF" href="${site}/account">Open My Studio →</a></p></div></div>`});
     return NextResponse.json({ok:true,decision:'declined',booking:kept});
   }
   if(decision!=='approve')return NextResponse.json({error:'Invalid cancellation decision.'},{status:400});
   if(!['refund','credit','none'].includes(outcome))return NextResponse.json({error:'Choose a valid cancellation outcome.'},{status:400});

   let refundId=null,creditHours=0;
   if(outcome==='refund'){
     if(!current.stripe_payment_intent_id||!['paid','part_refunded'].includes(current.payment_status))return NextResponse.json({error:'No refundable Stripe payment is attached to this booking.'},{status:409});
     const stripe=getStripe();
     const remaining=await remainingOriginalCardPence(stripe,current);
     if(!remaining)return NextResponse.json({error:'Nothing remains to refund.'},{status:409});
     const idem=`silkcrayon-cancel-refund-${id}-${Number(current.refunded_amount_pence||0)}-${remaining}`;
     const refund=await stripe.refunds.create({payment_intent:current.stripe_payment_intent_id,amount:remaining,reason:'requested_by_customer',metadata:{booking_id:id,internal_reason:'customer_cancelled'}},{idempotencyKey:idem});
     refundId=refund.id;
     const {error:ae}=await db.rpc('apply_booking_refund',{p_booking_id:id,p_stripe_refund_id:refund.id,p_amount_pence:remaining});if(ae)throw ae;
   }
   if(outcome==='credit'){
     creditHours=Number(current.duration_minutes||0)/60;
     if(creditHours<=0)return NextResponse.json({error:'This booking has no restorable studio hours.'},{status:409});
     const {error:creditError}=await db.from('credit_ledger').insert({
       customer_id:current.customer_id,booking_id:id,hours_delta:creditHours,
       note:'Cancellation request approved — studio credit restored',created_by_user_id:ctx.user.id
     });
     if(creditError&&creditError.code!=='23505')throw creditError;
   }

   const now=new Date().toISOString();
   const paymentPatch=outcome==='refund'?{}:{payment_status:current.payment_status};
   const {data:cancelled,error:ue}=await db.from('bookings').update({
     status:'cancelled',cancellation_reason_code:'customer_cancelled',cancellation_reason_note:note,
     cancelled_at:now,cancelled_by_user_id:ctx.user.id,cancellation_requested_at:null,cancellation_request_note:null,
     updated_at:now,...paymentPatch
   }).eq('id',id).select('*,customers(*)').single();if(ue)throw ue;
   await recordBookingEvent({db,booking:cancelled,eventType:'cancellation_request_approved',reasonCode:outcome,note:[note,outcome==='refund'?'Full card refund issued':outcome==='credit'?`${creditHours} studio hours restored`:'No refund or credit'].filter(Boolean).join(' · '),ctx,snapshot:current});
   {const idClose=await closeDryHireIdCheck(db,cancelled);if(!idClose.ok)console.error('Dry Hire ID cleanup after cancellation request approval needs retry',idClose.error)}
   if(cancelled.customers?.email){
     const outcomeText=outcome==='refund'?'A full card refund has been issued. Your bank/card provider controls how quickly it appears.':outcome==='credit'?`${creditHours} studio hour${creditHours===1?' has':'s have'} been restored to your My Studio balance.`:'No refund or studio credit has been issued for this cancellation.';
     await sendEmail({to:cancelled.customers.email,subject:`Your Silkcrayon session has been cancelled — ${cancelled.booking_date}`,html:`<div style="font-family:Arial;background:#08070a;color:#fff;padding:32px"><div style="max-width:620px;margin:auto;border:1px solid #3d3150;padding:30px"><div style="color:#C394FF;letter-spacing:3px;font-size:11px">SILKCRAYON STUDIOS</div><h1>Session cancelled.</h1><p style="color:#c8c1cc">Hi ${artist}, your <b>${cancelled.service_name}</b> session on ${cancelled.booking_date} at ${String(cancelled.start_time).slice(0,5)} has been cancelled.</p><p style="color:#fff"><b>${outcomeText}</b></p>${note?`<p style="color:#c8c1cc">${note}</p>`:''}<p><a style="color:#C394FF" href="${site}/account">Open My Studio →</a></p></div></div>`});
   }
   return NextResponse.json({ok:true,decision:'approved',outcome,refundId,creditHours,booking:cancelled});
 }
 if(body.changeRequestDecision){
   const {data:current,error:ce}=await db.from('bookings').select('*,customers(*)').eq('id',id).single();if(ce)throw ce;
   if(current.change_request_status!=='pending')return NextResponse.json({error:'No pending change request.'},{status:409});
   const base=process.env.NEXT_PUBLIC_SITE_URL||'https://silkcrayon-studio.vercel.app',artist=current.customers?.artist_name||current.customers?.full_name||'Artist';
   if(body.changeRequestDecision==='approve'){
     const {generateSlots}=await import('../../../../../lib/availability');
     const [{data:existing=[],error:existingError},{data:blockouts=[],error:blockoutError}]=await Promise.all([db.from('bookings').select('booking_date,id,start_time,end_time,status,hold_expires_at').gte('booking_date',new Date(new Date(current.change_requested_date+'T12:00:00Z').getTime()-86400000).toISOString().slice(0,10)).lte('booking_date',current.change_requested_date).in('status',['pending','confirmed']),db.from('blockouts').select('start_time,end_time,ignored_service_slugs').eq('booking_date',current.change_requested_date)]);
     const now=new Date().toISOString(),live=existing.filter(x=>x.id!==id&&(x.status==='confirmed'||!x.hold_expires_at||x.hold_expires_at>now));
     const slot=generateSlots(current.change_requested_date,current.duration_minutes,live,blockouts,current.service_slug).find(x=>x.start===String(current.change_requested_start).slice(0,5));
     if(!slot)return NextResponse.json({error:'Requested slot is no longer available. Decline this request and ask the customer to choose another.'},{status:409});
     const {error:me}=await db.rpc('approve_booking_reschedule_locked',{p_booking_id:id});if(me){if(String(me.message).includes('slot_unavailable'))return NextResponse.json({error:'Requested slot is no longer available.'},{status:409});throw me}
     const {data:approved,error:ae}=await db.from('bookings').select('*,customers(*)').eq('id',id).single();if(ae)throw ae;
     if(approved.customers?.email)await sendEmail({to:approved.customers.email,subject:'Your Silkcrayon session change is confirmed',html:`<div style="font-family:Arial;background:#08070a;color:#fff;padding:32px"><h1>Change confirmed.</h1><p>Hi ${artist}, your session has been moved to <b>${formatUkDate(approved.booking_date)} · ${String(approved.start_time).slice(0,5)}–${String(approved.end_time).slice(0,5)}</b>.</p><p><a style="color:#C394FF" href="${base}/account">Open My Studio →</a></p></div>`});
     if(approved.engineer_user_id){const ee=await staffEmail(approved.engineer_user_id);if(ee)await sendEmail({to:ee,subject:`Session change confirmed — ${artist}`,html:`<div style="font-family:Arial;background:#08070a;color:#fff;padding:32px"><h1>Schedule updated.</h1><p>${artist}'s session is now <b>${formatUkDate(approved.booking_date)} · ${String(approved.start_time).slice(0,5)}–${String(approved.end_time).slice(0,5)}</b>.</p><p><a style="color:#C394FF" href="${base}/admin/engineer">Open engineer dashboard →</a></p></div>`})}
     return NextResponse.json(approved);
   }
   if(body.changeRequestDecision==='decline'){
     const {data:declined,error:de}=await db.from('bookings').update({change_request_status:'declined',change_request_resolved_at:new Date().toISOString(),updated_at:new Date().toISOString()}).eq('id',id).select('*,customers(*)').single();if(de)throw de;
     if(declined.customers?.email)await sendEmail({to:declined.customers.email,subject:'Update on your Silkcrayon session change request',html:`<div style="font-family:Arial;background:#08070a;color:#fff;padding:32px"><h1>Your original session stays booked.</h1><p>Hi ${artist}, we couldn’t confirm the requested change this time. Your original session remains booked for <b>${formatUkDate(declined.booking_date)} · ${String(declined.start_time).slice(0,5)}</b>.</p><p>If you need another option, contact the studio or submit another request.</p><p><a style="color:#C394FF" href="${base}/account">Open My Studio →</a></p></div>`});
     return NextResponse.json(declined);
   }
   return NextResponse.json({error:'Invalid decision.'},{status:400});
 }
 const {data:before,error:beforeError}=await db.from('bookings').select('engineer_user_id').eq('id',id).single();if(beforeError)throw beforeError;
 const {data,error}=await db.from('bookings').update(patch).eq('id',id).select('*,customers(*)').single();if(error)throw error;
 let notification=null;
 if(assigned){const email=await staffEmail(assigned.user_id);if(email){const msg=engineerAssignedEmail(data,data.customers||{},assigned.engineer_name||assigned.full_name);notification=await sendStaffLoggedNotification({booking:data,type:'engineer_assignment',to:email,...msg,force:before.engineer_user_id!==assigned.user_id});}else notification={ok:false,error:'Engineer has no sign-in email.'};}
 return NextResponse.json({...data,notification});}catch(e){return NextResponse.json({error:e.message},{status:500})}}

export async function DELETE(request,{params}){
 try{
  const ctx=await getStaffContext();if(!ctx||ctx.profile.role!=='owner')return NextResponse.json({error:'Owner access required.'},{status:403});
  const {id}=await params,db=getAdminDb();
  const body=await request.json().catch(()=>({}));
  const {data:b,error}=await db.from('bookings').select('*,customers(*)').eq('id',id).single();if(error)throw error;
  if(Math.max(Number(b.amount_pence||0),Number(b.original_amount_pence||0))>100)return NextResponse.json({error:'Hard delete is restricted to test bookings of £1 or less. Cancel/refund real bookings instead.'},{status:409});
  const remainingRefundPence=Math.max(0,Number((b.price_revision_id?b.amount_paid_pence:b.amount_pence)||0)-Number(b.refunded_amount_pence||0));
  if(['paid','part_refunded'].includes(b.payment_status)&&remainingRefundPence>0)return NextResponse.json({error:`Refund the remaining £${(remainingRefundPence/100).toFixed(2)} test payment before deleting the booking record.`},{status:409});
  await recordBookingEvent({db,booking:b,eventType:'test_booking_deleted',reasonCode:String(body.reason||'test_data').slice(0,80),note:'Hard-deleted test record',ctx,snapshot:b});
  const {error:de}=await db.from('bookings').delete().eq('id',id);if(de)throw de;
  return NextResponse.json({ok:true});
 }catch(e){return NextResponse.json({error:e.message||'Could not delete booking.'},{status:500})}
}
