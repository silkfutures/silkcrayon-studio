import {NextResponse} from 'next/server';
import {getAdminDb} from '../../../../../lib/supabase';
import {getStaffContext} from '../../../../../lib/auth';
import {getStripe} from '../../../../../lib/stripe';
import {confirmationEmail,notifyAssignedEngineer,engineerAssignedEmail,sendLoggedNotification,sendStaffLoggedNotification} from '../../../../../lib/notifications';
import {sendLoggedSms} from '../../../../../lib/sms';
import {newToken,tokenHash} from '../../../../../lib/customerAuth';
import {londonDateTimeToUtc,londonDateOffset} from '../../../../../lib/time';
import {formatUkDate} from '../../../../../lib/dates';
import {ensureDryHireIdRequest} from '../../../../../lib/dryHireId';
import {recordBookingEvent} from '../../../../../lib/bookingEvents';
import {after} from 'next/server';
import {hasSessionStarted,pastSessionEmail} from '../../../../../lib/pastBookings';
import {ensureCallPrep} from '../../../../../lib/callPrep';

function money(v){return Math.round(Number(v||0)*100)}
function esc(v=''){return String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
function canonicalBase(origin=''){
 const configured=String(process.env.NEXT_PUBLIC_SITE_URL||'').trim().replace(/\/$/,'');
 if(!configured||/silkcrayon-studio\.vercel\.app/i.test(configured))return 'https://silkcrayon.com';
 return configured||origin;
}
export async function POST(req){try{
 const ctx=await getStaffContext();if(!ctx||ctx.profile.role!=='owner')return NextResponse.json({error:'Owner access required.'},{status:403});
 const b=await req.json(),db=getAdminDb();
 if(!b.customerId||!/^\d{4}-\d{2}-\d{2}$/.test(b.date||'')||!/^\d{2}:\d{2}$/.test(b.start||'')||!/^\d{2}:\d{2}$/.test(b.end||''))return NextResponse.json({error:'Artist, date and time are required.'},{status:400});
 const projectId=String(b.projectId||'').trim()||null;
 let project=null;
 if(projectId){const {data:p,error:pe}=await db.from('studio_projects').select('id,title,customer_id,status,project_type,recording_hours_included,recording_hours_used').eq('id',projectId).maybeSingle();if(pe)throw pe;if(!p)return NextResponse.json({error:'Project not found.'},{status:404});if(['lost','delivered'].includes(p.status))return NextResponse.json({error:'This project is closed.'},{status:409});if(p.customer_id&&p.customer_id!==b.customerId)return NextResponse.json({error:'This booking must use the customer linked to the project.'},{status:400});project=p;}
 const serviceSlug=project?(project.project_type==='dry-hire'?'dry-hire':project.project_type==='music'?'vocal-recording':project.project_type==='spoken-word'?'voiceover':'podcast-recording'):b.serviceSlug==='dry-hire'?'dry-hire':'vocal-recording',dryHire=serviceSlug==='dry-hire';
 const hours=Number(b.hours||0),duration=Math.round(hours*60),amount=money(b.amount);
 const paymentMode=project?'project_included':String(b.paymentMode||'unpaid');
 const isPartialPaid=!project&&paymentMode==='partial_paid';
 const dryHireIdRequired=dryHire?b.dryHireIdRequired!==false:true;
 let partialPaidPence=0,partialPaidMethod=null,balanceReminderDate=null,balancePaymentUrl=null;
 if(!Number.isFinite(hours)||hours<(dryHire?2:.5)||hours>8||duration<(dryHire?120:30))return NextResponse.json({error:dryHire?'Dry Hire has a 2-hour minimum.':'Choose between 0.5 and 8 hours.'},{status:400});
 if(dryHire&&!b.dryHireConfirmed)return NextResponse.json({error:'Confirm the lead hirer is 18+ and has agreed the Dry Hire Terms.'},{status:400});
 if(!project&&(!Number.isFinite(amount)||amount<30))return NextResponse.json({error:'Session value must be at least £0.30.'},{status:400});
 if(isPartialPaid){
  partialPaidPence=money(b.partialPaidAmount);partialPaidMethod=String(b.partialPaidMethod||'');balanceReminderDate=String(b.balanceReminderDate||'').trim();balancePaymentUrl=String(b.balancePaymentUrl||'').trim()||null;
  if(!Number.isFinite(partialPaidPence)||partialPaidPence<0||partialPaidPence>=amount)return NextResponse.json({error:'The amount already received must be £0 or more and less than the full session value.'},{status:400});
  if(!['bank_transfer','cash','external_card','other'].includes(partialPaidMethod))return NextResponse.json({error:'Choose how the deposit was received.'},{status:400});
  if(!/^\d{4}-\d{2}-\d{2}$/.test(balanceReminderDate))return NextResponse.json({error:'Choose a balance reminder date.'},{status:400});
  if(balanceReminderDate<londonDateOffset(0))return NextResponse.json({error:'The balance reminder date cannot be in the past.'},{status:400});
  if(balancePaymentUrl){try{const u=new URL(balancePaymentUrl);if(!['http:','https:'].includes(u.protocol))throw new Error('bad protocol')}catch{return NextResponse.json({error:'Paste a valid Monzo/payment link for the remaining balance.'},{status:400})}}
 }
 const when=londonDateTimeToUtc(b.date,b.start);
 if(!when||!Number.isFinite(when.getTime())||b.start>='24:00'||b.end>='24:00'||b.end<=b.start)return NextResponse.json({error:'Choose a valid session date and time, ending on the same day.'},{status:400});
 const pastSession=hasSessionStarted({booking_date:b.date,start_time:b.start});
 if(pastSession&&!b.pastSessionConfirmed)return NextResponse.json({error:'Confirm that this session has already taken place.'},{status:400});
 const {data:customer,error:ce}=await db.from('customers').select('*').eq('id',b.customerId).single();if(ce||!customer)return NextResponse.json({error:'Artist not found.'},{status:404});
 if(dryHire&&!customer.phone)return NextResponse.json({error:'Add a mobile number to the artist before creating a Dry Hire booking.'},{status:400});
 let engineer=null;
 if(!dryHire&&b.engineerUserId){const {data:e}=await db.from('staff_profiles').select('user_id,full_name,engineer_name,email,phone,photo_url,active,role').eq('user_id',b.engineerUserId).maybeSingle();if(e?.active)engineer=e}
 const {data:id,error:re}=await db.rpc('reserve_booking',{
  p_customer_id:customer.id,p_service_slug:serviceSlug,p_service_name:dryHire?'Studio Dry Hire':serviceSlug==='voiceover'?'Voiceover Recording':serviceSlug==='podcast-recording'?'Podcast Recording':'Studio Recording',
  p_booking_date:b.date,p_start_time:b.start,p_end_time:b.end,p_duration_minutes:duration,
  p_genre:null,p_notes:String(b.notes||'').slice(0,2000)||null,p_amount_pence:amount,p_hold_expires_at:null,
  p_harmful_music_policy_accepted:true
 });
 if(re){if(String(re.message).includes('slot_unavailable'))return NextResponse.json({error:'That time overlaps another booking or blockout.'},{status:409});throw re}
 const policyVersion='2026-08-14';
 const isManualPaid=project||paymentMode==='manual_paid';
 const {error:ue}=await db.from('bookings').update({
  status:'confirmed',payment_status:isManualPaid?'paid':'unpaid',payment_method:isPartialPaid?partialPaidMethod:(isManualPaid?'manual':'stripe'),hold_expires_at:null,project_id:project?.id||null,
  amount_paid_pence:isManualPaid?amount:(isPartialPaid?partialPaidPence:0),balance_payment_url:isPartialPaid?balancePaymentUrl:null,balance_payment_provider:isPartialPaid?(balancePaymentUrl?(/monzo/i.test(balancePaymentUrl)?'monzo':'external_link'):'bank_transfer'):null,balance_reminder_date:isPartialPaid?balanceReminderDate:null,balance_reminder_sent_at:null,
  dry_hire_terms_accepted:dryHire,dry_hire_terms_version:dryHire?'2026-09-05':null,dry_hire_lead_hirer_18_confirmed:dryHire,dry_hire_id_required:dryHire?dryHireIdRequired:true,
  assigned_engineer:engineer?(engineer.engineer_name||engineer.full_name):null,engineer_user_id:engineer?.user_id||null,
  terms_version:policyVersion,cancellation_policy_version:policyVersion,harmful_music_policy_version:policyVersion,privacy_policy_version:policyVersion,
  policy_accepted_at:new Date().toISOString(),harmful_music_policy_accepted:true,sms_reminder_consent:Boolean(customer.phone),
  internal_notes:`Admin-created booking by ${ctx.profile.full_name}${project?` · Included in project: ${project.title}`:''}${b.notes?` · ${String(b.notes).slice(0,500)}`:''}`,updated_at:new Date().toISOString()
 }).eq('id',id);if(ue)throw ue;
 const {data:booking}=await db.from('bookings').select('*,customers(*)').eq('id',id).single();
 let depositWarning=null;
 if(isPartialPaid&&partialPaidPence>0){
  const now=new Date().toISOString();
  const {error:depositError}=await db.from('studio_payments').insert({
   customer_id:customer.id,booking_id:id,created_by_user_id:ctx.user.id,created_by_name:ctx.profile.full_name,kind:'session',
   description:`Deposit · ${booking.service_name} · ${formatUkDate(booking.booking_date)} ${String(booking.start_time).slice(0,5)}`,
   amount_pence:partialPaidPence,list_amount_pence:partialPaidPence,hours_credit:0,session_hours:0,status:'paid',paid_at:now,
   payment_method:partialPaidMethod,payment_category:'deposit',discount_code:'none',discount_percent:0,discount_amount_pence:0
  });
  if(depositError){depositWarning='Booking created and the deposit is shown on the booking, but the payment ledger entry could not be saved. Do not create the booking again; open it and check the payment record.';console.error('Deposit ledger insert failed after manual booking',depositError.message||depositError);}
 }

 let portalUrl=null;try{const token=newToken(),expires=new Date(Date.now()+7*24*60*60*1000).toISOString();const {error:te}=await db.from('customer_access_tokens').insert({customer_id:customer.id,token_hash:tokenHash(token),expires_at:expires});if(!te)portalUrl=`${canonicalBase(new URL(req.url).origin)}/account/access?token=${encodeURIComponent(token)}`;}catch{}
 const {count}=await db.from('bookings').select('id',{count:'exact',head:true}).eq('customer_id',customer.id).in('status',['confirmed','completed']);
 const remainingPence=Math.max(0,amount-partialPaidPence);
 const paymentLabel=project?'Included in your project recording quote':isManualPaid?`£${(amount/100).toFixed(2)} · Paid manually`:isPartialPaid?`£${(partialPaidPence/100).toFixed(2)} paid · £${(remainingPence/100).toFixed(2)} remaining · reminder ${formatUkDate(balanceReminderDate)}`:`£${(amount/100).toFixed(2)} · Payment due`;
 const msg=pastSession?pastSessionEmail(booking,customer,{paymentLabel}):confirmationEmail(booking,customer,{firstTime:(count||0)<=1,paymentLabel,portalUrl,engineer});
 await sendLoggedNotification({booking,customer,type:pastSession?'past_session_recorded':'admin_booking_confirmation',...msg});
 if(customer.phone)await sendLoggedSms({booking,customer,type:pastSession?'past_session_recorded_sms':'admin_booking_confirmation_sms',body:pastSession?`Silkcrayon: recorded your past session on ${formatUkDate(booking.booking_date)} at ${String(booking.start_time).slice(0,5)}. ${paymentLabel}. This is not a new booking.`:project?`Silkcrayon: your project session is booked for ${formatUkDate(booking.booking_date)} at ${String(booking.start_time).slice(0,5)}–${String(booking.end_time).slice(0,5)}. This session is included in your project recording quote; editing/mixing is billed separately if agreed.`:dryHire?`Silkcrayon: your Dry Hire is booked for ${formatUkDate(booking.booking_date)} at ${String(booking.start_time).slice(0,5)}–${String(booking.end_time).slice(0,5)}. No Silkcrayon engineer is included. ${dryHireIdRequired?'If ID verification is still needed, a secure ID-check link will follow.':'No ID check is required for this booking.'}`:`Silkcrayon: you're booked for ${formatUkDate(booking.booking_date)} at ${String(booking.start_time).slice(0,5)}–${String(booking.end_time).slice(0,5)}. ${paymentLabel}. ${portalUrl||''}`});
 let idRequestWarning=null,idRequestSent=false;
 if(!pastSession&&dryHire&&dryHireIdRequired){
  try{const idResult=await ensureDryHireIdRequest({booking,customer,ctx,source:'manual_booking'});idRequestSent=Boolean(idResult?.emailSent||idResult?.smsSent||idResult?.verified||idResult?.status==='requested'||idResult?.status==='submitted');}
  catch(idError){
   idRequestWarning='Booking created, but the automatic ID request could not be sent. Open the booking and press Request ID.';
   console.error('Dry Hire ID request failed after manual booking',idError?.message||idError);
   try{await recordBookingEvent({db,booking,eventType:'dry_hire_id_request_failed',reasonCode:'manual_booking',note:String(idError?.message||idError).slice(0,500),ctx,snapshot:{customer_id:customer.id}})}catch{}
  }
 }
 if(dryHire&&!dryHireIdRequired){try{await recordBookingEvent({db,booking,eventType:'dry_hire_id_waived',reasonCode:'owner_booking_override',note:'Owner marked ID verification as not required for this Dry Hire booking.',ctx,snapshot:{customer_id:customer.id}})}catch{}}
 const assignmentNotification=!pastSession&&engineer?await notifyAssignedEngineer({...booking,customers:customer}):null;

 let paymentUrl=null,paymentLinkWarning=null;
 if(!project&&['pay_by_bank','card_or_bank'].includes(paymentMode)){try{
  const {data:payment,error:pe}=await db.from('studio_payments').insert({
   customer_id:customer.id,booking_id:id,created_by_user_id:ctx.user.id,created_by_name:ctx.profile.full_name,
   kind:'session',description:`${booking.service_name} · ${formatUkDate(booking.booking_date)} ${String(booking.start_time).slice(0,5)}`,
   amount_pence:amount,list_amount_pence:amount,hours_credit:0,status:'pending',discount_code:'none',discount_percent:0,discount_amount_pence:0
  }).select().single();if(pe)throw pe;
  const stripe=getStripe(),base=canonicalBase(new URL(req.url).origin);
  const methods=paymentMode==='pay_by_bank'?['pay_by_bank']:['card','pay_by_bank'];
  const session=await stripe.checkout.sessions.create({
   mode:'payment',payment_method_types:methods,invoice_creation:{enabled:true},customer_email:customer.email,
   client_reference_id:payment.id,metadata:{studio_payment_id:payment.id,booking_id:id,customer_id:customer.id,payment_kind:'session'},
   line_items:[{quantity:1,price_data:{currency:'gbp',unit_amount:amount,product_data:{name:`Silkcrayon — ${booking.service_name}`,description:`${formatUkDate(booking.booking_date)} · ${String(booking.start_time).slice(0,5)}–${String(booking.end_time).slice(0,5)} · Cardiff Bay`}}}],
   success_url:`${base}/booking/success?session_id={CHECKOUT_SESSION_ID}`,cancel_url:`${base}/account`
  });
  paymentUrl=session.url;
  await db.from('studio_payments').update({stripe_checkout_session_id:session.id}).eq('id',payment.id);
  await db.from('bookings').update({stripe_checkout_session_id:session.id}).eq('id',id);
  const methodLabel=paymentMode==='pay_by_bank'?'Pay by Bank':'card or Pay by Bank';
  const payHtml=`<div style="font-family:Arial;background:#08070a;color:#fff;padding:32px"><div style="max-width:620px;margin:auto;border:1px solid #3d3150;padding:30px"><div style="color:#C394FF;letter-spacing:3px;font-size:11px">SILKCRAYON STUDIOS</div><h1>Complete your session payment.</h1><p style="color:#c8c1cc">Hi ${esc(customer.artist_name||customer.full_name)}, ${pastSession?'your past session has been recorded.':'your session is in the calendar.'} Use the secure ${methodLabel} link below to pay <b>£${(amount/100).toFixed(2)}</b>.</p><p><a href="${paymentUrl}" style="display:inline-block;background:#C394FF;color:#09050d;padding:14px 20px;text-decoration:none;font-weight:800">PAY FOR SESSION →</a></p><p style="color:#8f8894;font-size:12px">Booking: ${formatUkDate(booking.booking_date)} · ${String(booking.start_time).slice(0,5)}–${String(booking.end_time).slice(0,5)}</p></div></div>`;
  await sendLoggedNotification({booking,customer,type:'manual_booking_payment_link',subject:'Complete your Silkcrayon session payment',html:payHtml});
  if(customer.phone)await sendLoggedSms({booking,customer,type:'manual_booking_payment_link_sms',body:`Silkcrayon payment: £${(amount/100).toFixed(2)} for your ${formatUkDate(booking.booking_date)} session. Pay securely here: ${paymentUrl}`});
 }catch(paymentError){paymentLinkWarning=paymentUrl?'Booking created, but payment-link delivery could not be confirmed. Open the existing booking to check before sending again.':'Booking created, but the payment link could not be created. Open the existing booking to arrange payment; do not create it again.';console.error('Booking payment link failed',paymentError?.message);}
 }
 if(project){await db.from('studio_projects').update({status:['quoted','accepted','deposit_due'].includes(project.status)?'scheduled':project.status,updated_at:new Date().toISOString()}).eq('id',project.id);}
 if(!pastSession)after(()=>ensureCallPrep({sourceType:'booking',sourceId:id,createdBy:ctx.user.id}).catch(error=>console.error('Automatic booking call prep failed',error?.message||error)));
 return NextResponse.json({ok:true,pastSession,assignmentNotification,bookingId:id,paymentUrl,paymentLinkWarning,depositWarning,idRequestSent,idRequestWarning,dryHireIdRequired:dryHire?dryHireIdRequired:null,projectId:project?.id||null});
}catch(e){return NextResponse.json({error:e.message||'Could not create booking.'},{status:500})}}
