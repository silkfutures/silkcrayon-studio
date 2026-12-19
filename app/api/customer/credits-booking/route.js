import {after, NextResponse} from 'next/server';
import {getCustomerContext} from '../../../../lib/customerAuth';
import {getAdminDb} from '../../../../lib/supabase';
import {SERVICES,priceFor} from '../../../../lib/services';
import {generateSlots} from '../../../../lib/availability';
import {confirmationEmail,newBookingOwnerEmail,ownerEmails,sendLoggedNotification,sendStaffLoggedNotification} from '../../../../lib/notifications';
import {futureStudioSlot} from '../../../../lib/creditBooking';
import {ensureCallPrep} from '../../../../lib/callPrep';

export async function POST(req){
 try{
  const ctx=await getCustomerContext(); if(!ctx)return NextResponse.json({error:'Sign in to use studio hours.'},{status:401});
  const b=await req.json(),service=SERVICES[b.service],duration=Number(b.duration);
  if(!service?.durations?.includes(duration))return NextResponse.json({error:'Invalid session.'},{status:400});
  if(!/^\d{4}-\d{2}-\d{2}$/.test(b.date||'')||!/^\d{2}:\d{2}$/.test(b.start||''))return NextResponse.json({error:'Invalid date or time.'},{status:400});
  if(['system-test','dry-hire'].includes(service.slug))return NextResponse.json({error:service.slug==='dry-hire'?'Dry hire is paid separately at its own rate.':'Test bookings cannot use studio hours.'},{status:400});
  const day=new Date(b.date+'T12:00:00Z');
  if(!Number.isFinite(day.getTime()) || day.toISOString().slice(0,10)!==b.date || !futureStudioSlot(b.date,b.start)){
    return NextResponse.json({error:'Choose a future session time at least five minutes from now.'},{status:400});
  }
  const db=getAdminDb(),now=new Date().toISOString();
  const results=await Promise.all([
    db.from('bookings').select('booking_date,start_time,end_time,status,hold_expires_at').gte('booking_date',new Date(new Date(b.date+'T12:00:00Z').getTime()-86400000).toISOString().slice(0,10)).lte('booking_date',b.date).in('status',['pending','confirmed']),
    db.from('blockouts').select('start_time,end_time,ignored_service_slugs').eq('booking_date',b.date),
    db.from('credit_ledger').select('hours_delta').eq('customer_id',ctx.customer.id)
  ]);
  if(results.some(result=>result.error))return NextResponse.json({error:'We couldn’t check your balance or the diary. Please try again.'},{status:503});
  const [existing,blockouts,ledger]=results.map(result=>result.data);
  const balance=ledger.reduce((n,x)=>n+Number(x.hours_delta||0),0),needed=duration/60;
  if(balance<needed)return NextResponse.json({error:`You have ${balance}h available but this session needs ${needed}h.`},{status:409});
  const live=existing.filter(x=>x.status==='confirmed'||!x.hold_expires_at||x.hold_expires_at>now);
  const chosen=generateSlots(b.date,duration,live,blockouts,service.slug).find(x=>x.start===b.start&&x.end===b.end);
  if(!chosen)return NextResponse.json({error:'That slot has just become unavailable.'},{status:409});
  const {data:id,error}=await db.rpc('reserve_credit_booking',{p_customer_id:ctx.customer.id,p_service_slug:service.slug,p_service_name:service.name,p_booking_date:b.date,p_start_time:b.start,p_end_time:b.end,p_duration_minutes:duration,p_genre:b.genre?.trim()||null,p_notes:b.notes?.trim()||null,p_amount_pence:priceFor(service,duration),p_harmful_music_policy_accepted:true});
  if(error){
    if(error.message?.includes('slot_unavailable'))return NextResponse.json({error:'That slot has just become unavailable.'},{status:409});
    if(error.message?.includes('insufficient_credits'))return NextResponse.json({error:'You don’t have enough hours valid on this date. Check your pass expiry or choose an earlier date.'},{status:409});
    throw error;
  }
  if(!id)throw new Error('Missing booking confirmation');
  // The RPC has already committed both the session and the debit. A delayed
  // receipt or failed notification must never prompt a second booking.
  after(()=>ensureCallPrep({sourceType:'booking',sourceId:id}).catch(()=>console.error('Automatic booking call prep failed')));
  after(async()=>{
    const {data:booking}=await db.from('bookings').select('*,customers(*)').eq('id',id).single();
    if(!booking){console.error('Could not load confirmed credit booking for notifications');return}
    if(booking.customers?.email){
      const msg=confirmationEmail(booking,booking.customers,{firstTime:false,paymentLabel:`${needed}h studio credit`});
      await sendLoggedNotification({booking,customer:booking.customers,type:'credit_booking_confirmation',...msg});
    }
    const owners=await ownerEmails();
    const msg=newBookingOwnerEmail(booking,booking.customers||{},{firstTime:false,bookingCount:0,lifetimeSpendPence:0,paymentLabel:`${needed}h credit used`});
    for(const email of owners)await sendStaffLoggedNotification({booking,type:'owner_new_booking',to:email,...msg});
  });
  return NextResponse.json({ok:true,bookingId:id});
 }catch(e){
  console.error('Credit booking failed',e?.code);
  return NextResponse.json({error:'We couldn’t confirm this booking. Check My Studio before trying again.'},{status:500});
 }
}
