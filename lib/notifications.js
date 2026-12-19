import {deliverWithActivity} from './messageActivity';
import { getAdminDb } from './supabase';

function siteUrl(){
 const configured=String(process.env.NEXT_PUBLIC_SITE_URL||'').trim().replace(/\/$/,'');
 if(!configured||/silkcrayon-studio\.vercel\.app/i.test(configured))return 'https://silkcrayon.com';
 return configured;
}
function fromAddress(){ return process.env.EMAIL_FROM || 'Silkcrayon Studio <bookings@silkcrayon.com>'; }
function studioAddress(){ return process.env.STUDIO_ADDRESS || 'Cardiff Bay, Cardiff'; }
function mapsUrl(){ return process.env.STUDIO_MAP_URL || 'https://www.google.com/maps/search/?api=1&query=Silkcrayon+Studios+Cardiff+Bay'; }
function reviewUrl(){ return process.env.GOOGLE_REVIEW_URL || ''; }
function gettingHereUrl(){return `${siteUrl()}/getting-here`;}
function publicImageUrl(v){
 const raw=String(v||'').trim();if(!raw)return '';
 if(/^https?:\/\//i.test(raw))return raw;
 return `${siteUrl()}${raw.startsWith('/')?'':'/'}${raw}`;
}
function arrivalBlock(engineer=null){
 const name=escapeHtml(engineer?.engineer_name||engineer?.full_name||'');
 const phone=escapeHtml(engineer?.phone||'');
 const photo=publicImageUrl(engineer?.photo_url);
 const engineerHtml=name?`<div style="margin:22px 0;padding:18px;border:1px solid #4b3966;background:#0d0914"><div style="display:flex;gap:16px;align-items:center">${photo?`<img src="${photo}" alt="${name}" width="86" height="86" style="width:86px;height:86px;object-fit:cover;border-radius:50%;display:block"/>`:''}<div><div style="font-size:11px;letter-spacing:2px;color:#C394FF;font-weight:700">YOUR ENGINEER</div><div style="color:#fff;font-size:22px;font-weight:800;margin-top:5px">${name}</div>${phone?`<div style="margin-top:5px"><a href="tel:${phone.replace(/\s+/g,'')}" style="color:#C394FF">${phone}</a></div>`:''}</div></div></div>`:`<p style="color:#9d96a2">Your assigned engineer and contact number will appear in your reminder once the session has been assigned.</p>`;
 return `<div style="margin:26px 0;padding:20px;border:1px solid #302b35;background:#0b090d"><div style="font-size:11px;letter-spacing:2px;color:#C394FF;font-weight:700">GETTING TO SILKCRAYON</div><p style="color:#fff"><b>The studio entrance is in the lane running through the middle of Portland House.</b></p><img src="${siteUrl()}/images/getting-here/lane-entrance.webp" alt="Silkcrayon lane entrance" style="display:block;width:100%;max-width:560px;height:auto;margin:16px 0;border:0"/><p>Do not wait at the main Portland House doors. Enter the lane, wait by the studio entrance and text your engineer when you arrive.</p>${engineerHtml}<p style="margin-bottom:0"><a href="${gettingHereUrl()}" style="color:#C394FF;font-weight:800">See directions, entrance photos & parking →</a></p></div>`;
}
function dryHireArrivalBlock(){return `<div style="margin:26px 0;padding:20px;border:1px solid #302b35;background:#0b090d"><div style="font-size:11px;letter-spacing:2px;color:#C394FF;font-weight:700">GETTING TO SILKCRAYON</div><p style="color:#fff"><b>The studio entrance is in the lane running through the middle of Portland House.</b></p><p>Do not wait at the main Portland House doors. Enter the lane and wait by the studio entrance. Silkcrayon staff will manage access for your hire.</p><p style="margin-bottom:0"><a href="${gettingHereUrl()}" style="color:#C394FF;font-weight:800">See directions, entrance photos & parking →</a></p></div>`;}
function prettyDate(v){try{return new Intl.DateTimeFormat('en-GB',{weekday:'long',day:'numeric',month:'long',year:'numeric',timeZone:'Europe/London'}).format(new Date(`${v}T12:00:00Z`));}catch{return v;}}
function calendarUrl(b){const clean=x=>String(x||'').replace(/:/g,'').slice(0,4)+'00';const d=String(b.booking_date).replaceAll('-','');const endDate=String(b.end_time).slice(0,5)<=String(b.start_time).slice(0,5)?new Date(new Date(b.booking_date+'T12:00:00Z').getTime()+86400000).toISOString().slice(0,10).replaceAll('-',''):d;const q=new URLSearchParams({action:'TEMPLATE',text:`Silkcrayon Studios — ${b.service_name}`,dates:`${d}T${clean(b.start_time)}/${endDate}T${clean(b.end_time)}`,location:studioAddress()});return `https://calendar.google.com/calendar/render?${q}`;}
function escapeHtml(v=''){return String(v).replace(/[&<>\"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','\"':'&quot;'}[c]));}
const esc=escapeHtml; // compatibility alias for older compiled customer-access email code
function shell(title,body,cta){return `<!doctype html><html><body style="margin:0;background:#08070a;color:#f7f3fa;font-family:Arial,sans-serif"><div style="max-width:620px;margin:auto;padding:42px 22px"><div style="color:#C394FF;font-size:12px;letter-spacing:3px;font-weight:700">SILKCRAYON STUDIO</div><h1 style="font-size:34px;line-height:1;margin:18px 0">${title}</h1><div style="color:#c8c1cc;font-size:16px;line-height:1.7">${body}</div>${cta?`<p style="margin-top:30px"><a href="${cta.href}" style="background:#C394FF;color:#0b0710;padding:14px 20px;text-decoration:none;font-weight:800;display:inline-block">${cta.label}</a></p>`:''}<p style="border-top:1px solid #302b35;margin-top:36px;padding-top:20px;color:#8f8894;font-size:12px">Cardiff Bay · Silkcrayon Studio</p></div></body></html>`}

export async function sendEmail({to,subject,html,attachments=[],source='Studio email',actor=null}){return deliverWithActivity({channel:'email',to,subject,source,actor},()=>sendEmailTransport({to,subject,html,attachments}));}

async function sendEmailTransport({to,subject,html,attachments=[]}){
 const key=process.env.RESEND_API_KEY;
 if(!key) return {ok:false,skipped:true,error:'RESEND_API_KEY is not configured'};
 const recipients=Array.isArray(to)?to:[to];
 const text=String(html||'').replace(/<style[\s\S]*?<\/style>/gi,' ').replace(/<[^>]+>/g,' ').replace(/&nbsp;/g,' ').replace(/&amp;/g,'&').replace(/&#39;/g,"'").replace(/&quot;/g,'"').replace(/\s+/g,' ').trim();
 const payload={from:fromAddress(),to:recipients,subject,html,text};
 if(attachments.length)payload.attachments=attachments;
 if(process.env.EMAIL_REPLY_TO)payload.reply_to=process.env.EMAIL_REPLY_TO;
 try{const r=await fetch('https://api.resend.com/emails',{method:'POST',headers:{Authorization:`Bearer ${key}`,'Content-Type':'application/json'},body:JSON.stringify(payload)});
 const data=await r.json().catch(()=>({}));
 if(!r.ok) return {ok:false,error:data?.message||`Email provider returned ${r.status}`};
 return {ok:true,id:data.id};}catch(error){return {ok:false,error:error.message||'Email provider unavailable'};}
}

async function upsertLog({bookingId=null,customerId=null,type,recipient,subject,force=false}){
 const db=getAdminDb();
 const q=db.from('notification_log').select('id,status').eq('notification_type',type).eq('recipient',recipient);
 if(bookingId)q.eq('booking_id',bookingId); else q.is('booking_id',null);
 const {data:existing}=await q.maybeSingle();
 if(existing?.status==='sent'&&!force) return {duplicate:true,id:existing.id};
 if(existing?.id)return {id:existing.id};
 const {data,error}=await db.from('notification_log').insert({booking_id:bookingId,customer_id:customerId,notification_type:type,recipient,subject,status:'queued'}).select('id').single();
 if(error)throw error; return {id:data.id};
}

export async function sendLoggedNotification({booking,customer,type,subject,html}){
 let attachments=[];
 if(['booking_confirmation','admin_booking_confirmation','credit_booking_confirmation','manual_booking_payment_link','balance_payment_reminder','booking_payment_receipt','past_session_recorded','past_session_payment_received'].includes(type)){
  try{
   const db=getAdminDb(),{documentAttachment,storeDocumentSnapshot}=await import('./documents');
   attachments=[await documentAttachment(db,'booking',booking,customer)];
   if(['booking_confirmation','admin_booking_confirmation','past_session_recorded','past_session_payment_received','booking_payment_receipt'].includes(type)){
    const {receiptEligible,receiptModel}=await import('./receiptModel');
    const {bookingDocumentModel}=await import('./documentModel');
    if(receiptEligible('booking',booking)&&bookingDocumentModel(booking,customer).kind!=='receipt'){
     const {renderDocumentPdf}=await import('./documentPdf'),{documentFilename}=await import('./documentNumber');
     const doc=await storeDocumentSnapshot(db,'booking',booking.id,receiptModel('booking',booking,customer));
     const bytes=await renderDocumentPdf(doc);
     attachments.push({filename:documentFilename(doc),content:bytes.toString('base64'),content_type:'application/pdf'});
    }
   }
  }
  catch(error){console.error('Booking PDF attachment failed',error);try{await getAdminDb().from('notification_log').insert({booking_id:booking.id,customer_id:customer?.id,notification_type:'booking_pdf_failed',recipient:customer?.email,subject:'Booking PDF generation failed',status:'failed',error:String(error.message).slice(0,500)});}catch{} }
 }
 const recipient=customer?.email;
 if(!booking?.id||!recipient)return {ok:false,skipped:true};
 try{
  const log=await upsertLog({bookingId:booking.id,customerId:customer.id,type,recipient,subject});
  if(log.duplicate)return {ok:true,duplicate:true};
  const result=await sendEmail({to:recipient,subject,html,attachments,source:type});
  try{await getAdminDb().from('notification_log').update({status:result.ok?'sent':result.skipped?'skipped':'failed',provider_id:result.id||null,error:result.error||null,sent_at:result.ok?new Date().toISOString():null}).eq('id',log.id);}catch(error){console.error('Workflow status update failed',error);}
  return result;
 }catch(e){
  // A notification-log/schema issue must not make a successfully-created
  // booking look like it failed. Still attempt the email directly.
  console.error('Notification log failed; sending email without log',type,e?.message||e);
  return await sendEmail({to:recipient,subject,html,attachments,source:type});
 }
}

export async function sendStaffLoggedNotification({booking,type,to,subject,html,force=false}){
 if(!booking?.id||!to)return {ok:false,skipped:true};
 const recipient=String(to).toLowerCase();
 try{
  const log=await upsertLog({bookingId:booking.id,type,recipient,subject,force});
  if(log.duplicate)return {ok:true,duplicate:true};
  const result=await sendEmail({to:recipient,subject,html,source:type});
  try{await getAdminDb().from('notification_log').update({status:result.ok?'sent':result.skipped?'skipped':'failed',provider_id:result.id||null,error:result.error||null,sent_at:result.ok?new Date().toISOString():null}).eq('id',log.id);}catch(error){console.error('Workflow status update failed',error);}
  return result;
 }catch(e){
  // Notification logging must never break booking or assignment workflows.
  return await sendEmail({to:recipient,subject,html,source:type});
 }
}

export async function staffEmail(userId){
 if(!userId)return null;
 const {data,error}=await getAdminDb().auth.admin.getUserById(userId);
 if(error)return null;
 return data?.user?.email||null;
}

export async function ownerEmails(){
 const db=getAdminDb(); const {data:owners=[]}=await db.from('staff_profiles').select('user_id').eq('role','owner').eq('active',true);
 const emails=[]; for(const o of owners){const email=await staffEmail(o.user_id);if(email)emails.push(email)}
 return [...new Set(emails)];
}

export function confirmationEmail(b,c,{firstTime=false,paymentLabel=null,portalUrl=null,engineer=null}={}){if(b.service_slug==='dry-hire'){const artist=escapeHtml(c.artist_name||c.full_name);const portal=portalUrl?`<p><a href="${portalUrl}" style="color:#C394FF;font-weight:800">Open My Studio →</a></p>`:'';return {subject:`Your Silkcrayon dry hire is booked — ${prettyDate(b.booking_date)}`,html:shell('Your studio is booked.',`<p>Hi ${artist}, your Silkcrayon dry hire is confirmed.</p><p><b>${escapeHtml(b.service_name)}</b><br>${prettyDate(b.booking_date)}<br>${String(b.start_time).slice(0,5)}–${String(b.end_time).slice(0,5)}<br>${escapeHtml(studioAddress())}</p><p><b>${escapeHtml(paymentLabel||`£${(Number(b.amount_pence||0)/100).toFixed(2)} · Paid`)}</b></p><div style="margin:24px 0;padding:18px;border:1px solid #4b3966;background:#0d0914"><b style="color:#fff">DRY HIRE</b><p>No Silkcrayon engineer is included. You or your own engineer are responsible for operating the session and looking after the studio equipment and your guests. Silkcrayon staff may remain on-site and will manage access.</p><p>Bring any drives, adapters, session files or laptops you need and allow time within your booking for setup, bounce/export and pack-down.</p><p><b>Lead hirer:</b> ${b.dry_hire_id_required===false?'No ID check is required for this booking.':'18+ photo-ID verification is required before dry-hire access. If you are not already verified, a separate secure ID-check link will be sent to you.'}</p></div>${dryHireArrivalBlock()}${portal}<p style="font-size:12px;color:#8f8894">Dry Hire Terms accepted at checkout · Booking reference: ${String(b.id).slice(0,8).toUpperCase()}</p>`,{label:'DRY HIRE TERMS',href:`${siteUrl()}/dry-hire-terms`})}};const artist=escapeHtml(c.artist_name||c.full_name);const guide=firstTime?`<h2 style="color:white">Welcome to Silkcrayon</h2><p>Silkcrayon was built as a studio artists can grow with — not just a room you rent by the hour. We care about performance, vocal layers, creative decisions and making sure you leave with something you’re proud to play.</p><p><b>Before you arrive</b><br>Bring any beats, stems, reference tracks or files you need. Downloading them beforehand means more time creating.</p><p><b>When you arrive</b><br>Arrive 5–10 minutes early. Your engineer will get you settled and understand what you want to achieve.</p><p><b>Your booked time</b><br>Your session includes setup, recording, in-session processing and exporting files.</p><p><b>No Harmful Music Policy</b><br>Silkcrayon is a positive creative environment. Your booking confirms acceptance of our No Harmful Music Policy. We may decline music that glorifies violence, exploitation or the degradation of others.</p>`:`<p>Good to have you back. Everything is set for your next session.</p>`;const portal=portalUrl?`<div style="margin:24px 0;padding:18px;border:1px solid #4b3966;background:#0d0914"><b style="color:#fff">MY STUDIO</b><p>View this booking, your studio-hour balance and future sessions in your Silkcrayon account.</p><p><a href="${portalUrl}" style="color:#C394FF;font-weight:800">Open My Studio →</a></p><p style="font-size:11px;color:#8f8894;margin-bottom:0">This secure sign-in link is one-use and expires after 7 days.</p></div>`:'';return {subject:firstTime?'You’re booked in — welcome to Silkcrayon':`You’re booked in — ${prettyDate(b.booking_date)} at ${String(b.start_time).slice(0,5)}`,html:shell('You’re booked in.',`<p>Hi ${artist}, your Silkcrayon session is confirmed.</p><p><b>${escapeHtml(b.service_name)}</b><br>${prettyDate(b.booking_date)}<br>${String(b.start_time).slice(0,5)}–${String(b.end_time).slice(0,5)}<br>${escapeHtml(studioAddress())}</p><p><b>${escapeHtml(paymentLabel||`£${(Number(b.amount_pence||0)/100).toFixed(2)} · Paid`)}</b></p>${guide}${arrivalBlock(engineer)}${portal}<p style="font-size:12px;color:#8f8894">Booking reference: ${String(b.id).slice(0,8).toUpperCase()}</p>`,{label:'ADD TO CALENDAR',href:calendarUrl(b)})}}
export function newBookingOwnerEmail(b,c,stats={}){return {subject:`New booking — ${c.artist_name||c.full_name} · ${b.booking_date} ${String(b.start_time).slice(0,5)}`,html:shell('New booking.',`<p><b>${escapeHtml(c.artist_name||c.full_name)}</b> · ${stats.firstTime?'NEW CUSTOMER':'RETURNING CUSTOMER'}</p><p>${escapeHtml(c.email||'')}<br>${escapeHtml(c.phone||'')}</p><p><b>${escapeHtml(b.service_name)}</b><br>${prettyDate(b.booking_date)}<br>${String(b.start_time).slice(0,5)}–${String(b.end_time).slice(0,5)}<br>${escapeHtml(stats.paymentLabel||`£${(Number(b.amount_pence||0)/100).toFixed(2)} · Paid`)}</p><p><b>Genre:</b> ${escapeHtml(b.genre||c.preferred_genre||'—')}<br><b>Customer note:</b> ${escapeHtml(b.notes||'—')}</p><p><b>History:</b> ${stats.firstTime?'First booking':`${stats.bookingCount||0} bookings · £${(Number(stats.lifetimeSpendPence||0)/100).toFixed(2)} lifetime spend`}</p>${b.service_slug==='dry-hire'?'<p><b>Dry hire:</b> no Silkcrayon engineer is included.</p>':'<p>This booking is waiting for an engineer to be assigned.</p>'}`,{label:b.service_slug==='dry-hire'?'VIEW BOOKING':'ASSIGN ENGINEER',href:`${siteUrl()}/admin`})}}
export function engineerAssignedEmail(b,c,engineerName){const cal=calendarUrl(b);return {subject:`New session assigned — ${b.booking_date} at ${String(b.start_time).slice(0,5)}`,html:shell('Session assigned.',`<p>Hi ${escapeHtml(engineerName)}, you’ve been assigned a Silkcrayon session.</p><p><b>${escapeHtml(c.artist_name||c.full_name)}</b><br>${escapeHtml(b.service_name)}<br>${prettyDate(b.booking_date)}<br>${String(b.start_time).slice(0,5)}–${String(b.end_time).slice(0,5)}<br>${escapeHtml(studioAddress())}</p>${b.preferred_engineer_name?`<p style="color:#C394FF"><b>Artist preference:</b> ${escapeHtml(b.preferred_engineer_name)}</p>`:''}<p style="margin-top:22px"><a href="${cal}" style="display:inline-block;border:1px solid #C394FF;border-radius:999px;padding:11px 15px;color:#fff;text-decoration:none;font-weight:800">ADD TO CALENDAR</a></p>`,{label:'VIEW SESSION',href:`${siteUrl()}/admin/engineer/session/${b.id}`})}}
export function reminderEmail(b,c,{firstTime=false,engineer=null}={}){if(b.service_slug==='dry-hire'){const artist=escapeHtml(c.artist_name||c.full_name);return {subject:`Tomorrow at ${String(b.start_time).slice(0,5)} — your Silkcrayon dry hire`,html:shell('Your dry hire is tomorrow.',`<p>Hi ${artist}, your studio is ready for tomorrow.</p><p><b>${escapeHtml(b.service_name)}</b><br>${prettyDate(b.booking_date)}<br>${String(b.start_time).slice(0,5)}–${String(b.end_time).slice(0,5)}<br>${escapeHtml(studioAddress())}</p><div style="margin:24px 0;padding:18px;border:1px solid #4b3966;background:#0d0914"><b style="color:#fff">REMEMBER</b><p>No Silkcrayon engineer is included. Bring the session files, drives, adapters and anything your engineer needs. Setup, exporting and pack-down all sit inside the booked time.</p><p><b>ID check:</b> ${b.dry_hire_id_required===false?'Not required for this booking':c.dry_hire_id_verified_at?'Verified ✓':'Still required before access. We will resend your secure ID-check link.'}</p></div>${dryHireArrivalBlock()}<p><a href="${siteUrl()}/dry-hire-terms" style="color:#C394FF">Review Dry Hire Terms →</a></p>`,{label:'GETTING HERE',href:gettingHereUrl()})}};
 const artist=escapeHtml(c.artist_name||c.full_name);
 const firstGuide=firstTime?`<div style="margin:24px 0;padding:20px;border:1px solid #3a3043;background:#0d0a11"><p style="margin-top:0;color:#fff"><b>YOUR FIRST SESSION</b></p><p>Bring your beat, stems or reference tracks downloaded where possible. Arrive 5–10 minutes early and we’ll get you settled before you start.</p><p style="margin-bottom:0">You don’t need to have everything figured out — your engineer will help you get the most from the session.</p></div>`:'';
 const engineerName=engineer?.engineer_name||engineer?.full_name||'';
 const engineerLine=engineerName?`<br>Engineer: <b>${escapeHtml(engineerName)}</b>`:'';
 return {
  subject:`Tomorrow at ${String(b.start_time).slice(0,5)} — your Silkcrayon session`,
  html:shell('Your session is tomorrow.',`<p>Hi ${artist}, everything is set for your session tomorrow.</p><div style="margin:22px 0;padding:20px;border:1px solid #302b35;background:#0b090d"><p style="margin:0;color:#fff"><b>${escapeHtml(b.service_name)}</b><br>${prettyDate(b.booking_date)}<br>${String(b.start_time).slice(0,5)}–${String(b.end_time).slice(0,5)}${engineerLine}<br>${escapeHtml(studioAddress())}</p></div>${firstGuide}${arrivalBlock(engineer)}<p><b>Before you arrive</b><br>Bring anything you need for the session and arrive 5–10 minutes early.</p><p style="font-size:13px;color:#9d96a2">Need to move your session? Change requests must be submitted at least 48 hours before the booking, so the change-request window has now closed.</p><p><a href="${siteUrl()}/account" style="color:#C394FF">View in My Studio →</a></p>`,{label:'GETTING HERE',href:gettingHereUrl()})
 };
}
export function sessionFollowupEmail(b,c,pricing={}){const artist=escapeHtml(c.artist_name||c.full_name);const hourly=Number(pricing.studioHourlyPricePence||5000),relaunch=Number(pricing.relaunchOfferPricePence||9000),normal=hourly*2,finish=Number(pricing.studioFinishPricePence||6000);const money=p=>`£${(p/100).toFixed(p%100?2:0)}`;const offer=`<div style="margin:24px 0;padding:18px;border:1px solid #3d3047;background:#0d0a10"><b style="color:#fff">Keep the momentum.</b><p>Book your next 2 studio hours for <b style="color:#C394FF">${money(relaunch)}</b> instead of ${money(normal)}. Limited relaunch offer, one per customer.</p><p><a href="${siteUrl()}/relaunch-offer" style="color:#C394FF;font-weight:bold">Get 2 hours for ${money(relaunch)} →</a></p></div>`;const mix=`<div style="margin:24px 0;padding:18px;border:1px solid #3d3047;background:#0d0a10"><b style="color:#fff">Want us to finish this track?</b><p>Add a <b>Studio Finish for ${money(finish)}</b>: a focused pass for cleanup, vocal polish, effect refinement and final mastering after the session.</p><p><a href="${siteUrl()}/account/mix-master" style="color:#C394FF;font-weight:bold">Add Studio Finish →</a></p></div>`;const review=reviewUrl()?`<p><b>Enjoyed your session?</b><br>An honest Google review really helps an independent studio like ours.</p><p><a href="${reviewUrl()}" style="color:#C394FF">Leave a Google review →</a></p>`:'';return {subject:'Thanks for creating with us today',html:shell('Thanks for creating with us.',`<p>Hi ${artist}, thanks for spending your session at Silkcrayon today.</p>${offer}${mix}${review}<p style="font-size:12px;color:#8f8894">The rebooking offer is separate from leaving a review.</p>`,{label:'BOOK NEXT SESSION',href:`${siteUrl()}/booking`})}}
export function bookAgainEmail(b,c){const artist=escapeHtml(c.artist_name||c.full_name);return {subject:'Ready for the next session?',html:shell('Keep the momentum.',`<p>Hi ${artist}, if you want to keep building while it’s fresh, you can book your next Silkcrayon session below.</p>`,{label:'BOOK NEXT SESSION',href:`${siteUrl()}/booking`})}}

export function customerAccessEmail(c,href){
  const artist=escapeHtml(c.artist_name||c.full_name||'there');
  return {
    subject:'Your Silkcrayon sign-in link',
    html:shell(
      'Your studio, one tap away.',
      `<p>Hi ${artist}, use the secure link below to access your Silkcrayon bookings and studio-hour balance.</p>
       <p style="font-size:12px;color:#8f8894">This link expires in 30 minutes and can only be used once.</p>`,
      {label:'OPEN MY SILKCRAYON',href}
    )
  };
}

export function packagePurchaseEmail(p,c){
  const artist=escapeHtml(c.artist_name||c.full_name||'there');
  const description=escapeHtml(p.description||`${Number(p.hours_credit||0)} studio hours`);
  const hours=Number(p.hours_credit||0);
  const paid=`£${(Number(p.amount_pence||0)/100).toFixed(2)}`;
  return {
    subject:`Your ${hours} Silkcrayon studio hour${hours===1?' is':'s are'} ready`,
    html:shell(
      'Your studio hours are ready.',
      `<p>Hi ${artist}, payment is complete and <b>${hours} studio hour${hours===1?' has':'s have'} been added to your Silkcrayon balance.</b></p>
       <p><b>${description}</b><br>${paid} paid</p>
       <p>You do not need to choose a date yet. When you are ready, use the link below and sign in with the email you used at checkout. You can choose an available session without paying again.</p>`,
      {label:'BOOK WITH YOUR HOURS',href:`${siteUrl()}/account/book`}
    )
  };
}


export function noShowEmail(b,c){
 const artist=escapeHtml(c.artist_name||c.full_name||'there');
 return {
  subject:'We missed you at Silkcrayon',
  html:shell('We missed you.',`<p>Hi ${artist}, we had you booked for <b>${prettyDate(b.booking_date)} at ${String(b.start_time).slice(0,5)}</b> and the session has been marked as a no-show.</p><p>If something happened, you can reply to this email and let us know. Otherwise, you can choose another session below when you’re ready.</p><p style="font-size:12px;color:#8f8894">A no-show does not automatically create a refund or restore prepaid hours.</p>`,{label:'BOOK ANOTHER SESSION',href:`${siteUrl()}/booking`})
 };
}
export function bookingCancelledEmail(b,c,{reason='',note='',refunded=false}={}){
 const artist=escapeHtml(c.artist_name||c.full_name||'there');
 const reasonText=reason?`<p><b>Reason:</b> ${escapeHtml(String(reason).replaceAll('_',' '))}</p>`:'';
 const money=refunded?'<p>A refund has also been issued separately.</p>':'<p>If any refund or credit adjustment is due, the studio will handle that separately.</p>';
 return {
  subject:`Your Silkcrayon session has been cancelled — ${prettyDate(b.booking_date)}`,
  html:shell('Session cancelled.',`<p>Hi ${artist}, your <b>${escapeHtml(b.service_name)}</b> session on ${prettyDate(b.booking_date)} at ${String(b.start_time).slice(0,5)} has been cancelled.</p>${reasonText}${note?`<p>${escapeHtml(note)}</p>`:''}${money}`,{label:'BOOK ANOTHER SESSION',href:`${siteUrl()}/booking`})
 };
}

export function mixMasterPurchaseEmail(p,c,pricing={}){const artist=escapeHtml(c.artist_name||c.full_name||'there');const turnaround=pricing.studioFinishTurnaround||'within 7 days';const revisions=Number(pricing.studioFinishRevisions??1);return {subject:'Your Studio Finish is booked 🎧',html:shell('Your Studio Finish is booked.',`<p>Hi ${artist}, your Studio Finish is now in the Silkcrayon queue.</p><div style="margin:22px 0;padding:20px;border:1px solid #332b3b;background:#0d0a10"><p style="margin-top:0"><b style="color:#fff">What happens next</b><br>We’ll reopen the track with fresh ears for detailed cleanup, vocal polish, effect refinement, balance and a final release-ready master.</p><p><b style="color:#fff">Turnaround</b><br>${escapeHtml(turnaround)}</p><p><b style="color:#fff">Revisions</b><br>${revisions} revision round${revisions===1?'':'s'} ${revisions===1?'is':'are'} included.</p></div><p>If we need missing files or references, the studio will contact you.</p>`,{label:'OPEN MY STUDIO',href:`${siteUrl()}/account`})}}

export function filesReadyEmail(b,c,{href,expiresAt}={}){
 const artist=escapeHtml(c?.artist_name||c?.full_name||'there');
 const review=reviewUrl()?`<div style="margin:24px 0;padding:18px;border:1px solid #302b35;background:#0b090d"><b style="color:#fff">How was your session?</b><p>If you have a minute, an honest Google review really helps an independent studio.</p><p><a href="${reviewUrl()}" style="color:#C394FF;font-weight:800">Leave an honest Google review →</a></p></div>`:'';
 const expiry=expiresAt?`<p style="font-size:12px;color:#9c94a1"><b style="color:#fff">Download window:</b> uploaded files are available for 30 days. Save your copy before the link expires.</p>`:'';
 return {subject:'Your Silkcrayon files are ready 🎧',html:shell('Your files are ready.',`<p>Hi ${artist}, your files from Silkcrayon are ready.</p><p>Use the secure link below to open your delivery.</p>${expiry}<div style="margin:24px 0;padding:18px;border:1px solid #3d3047;background:#0d0a10"><b style="color:#fff">Ready for the next one?</b><p>Keep the momentum while the work is still fresh.</p><p><a href="${siteUrl()}/booking" style="color:#C394FF;font-weight:800">Book your next session →</a></p></div>${review}`,{label:'OPEN YOUR FILES',href})};
}

export async function notifyAssignedEngineer(booking,{force=false}={}){
 if(!booking?.engineer_user_id||booking.service_slug==='dry-hire')return {ok:false,skipped:true};
 try{const to=await staffEmail(booking.engineer_user_id);if(!to)return {ok:false,error:'Engineer sign-in email unavailable'};
 return await sendStaffLoggedNotification({booking,type:'engineer_assignment',to,force,...engineerAssignedEmail(booking,booking.customers||{},booking.assigned_engineer||'Engineer')});
 }catch(error){console.error('Assignment email failed',error.message);return {ok:false,error:error.message};}
}

