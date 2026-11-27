import {NextResponse} from 'next/server';
import {getStaffContext} from '../../../../../lib/auth';
import {getAdminDb} from '../../../../../lib/supabase';
import {getStripe} from '../../../../../lib/stripe';

export async function PATCH(req,{params}){
 try{
  const ctx=await getStaffContext();
  if(!ctx||ctx.profile.role!=='owner')return NextResponse.json({error:'Owner access required.'},{status:403});
  const {id}=await params,body=await req.json(),db=getAdminDb();
  const fullName=String(body.fullName||'').trim(),email=String(body.email||'').trim().toLowerCase();
  if(req.headers.get('sec-fetch-site')==='cross-site')return NextResponse.json({error:'Invalid origin.'},{status:403});
  if(!fullName||!email)return NextResponse.json({error:'Name and email are required.'},{status:400});
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))return NextResponse.json({error:'Enter a valid email address.'},{status:400});
  if(fullName.length>120||email.length>254||String(body.phone||'').length>50||String(body.instagram||'').length>200||String(body.artistName||'').length>120||String(body.postcode||'').length>12||String(body.goals||'').length>4000)return NextResponse.json({error:'Some artist details are too long.'},{status:400});
  const {data:clash}=await db.from('customers').select('id,artist_name,full_name').eq('email',email).neq('id',id).maybeSingle();
  if(clash)return NextResponse.json({error:`That email already belongs to another artist (${clash.artist_name||clash.full_name}).`},{status:409});
  const patch={full_name:fullName,email,artist_name:String(body.artistName||'').trim()||null,phone:String(body.phone||'').trim()||null,instagram:String(body.instagram||'').trim()||null,preferred_genre:String(body.preferredGenre||'').trim()||null,area:String(body.area||'').trim()||null,...('postcode' in body?{postcode:String(body.postcode||'').trim().toUpperCase()||null}:{}),goals:String(body.goals||'').trim()||null,sms_service_consent:Boolean(String(body.phone||'').trim()),updated_at:new Date().toISOString()};
  const {data,error}=await db.from('customers').update(patch).eq('id',id).select().single();
  if(error){if(error.code==='23505')return NextResponse.json({error:'That email already belongs to another artist.'},{status:409});throw error;}
  await db.from('crm_contacts').update({full_name:data.full_name,email:data.email,phone:data.phone,updated_at:new Date().toISOString()}).eq('customer_id',id);
  return NextResponse.json({ok:true,customer:data});
 }catch(e){console.error('Update customer failed',e);return NextResponse.json({error:e.message||'Could not update artist.'},{status:500});}
}

export async function DELETE(req,{params}){
 try{
  const ctx=await getStaffContext();
  if(!ctx||ctx.profile.role!=='owner')return NextResponse.json({error:'Owner access required.'},{status:403});
  const {id}=await params,db=getAdminDb();

  const {data:testBookings=[],error:be}=await db.from('bookings')
   .select('id,amount_pence,refunded_amount_pence,payment_status,stripe_payment_intent_id')
   .eq('customer_id',id).lte('amount_pence',100).or('original_amount_pence.is.null,original_amount_pence.lte.100');
  if(be)throw be;

  let stripe=null;
  for(const b of (testBookings||[])){
   if(!['paid','part_refunded'].includes(b.payment_status))continue;
   const amount=Number(b.amount_pence||0),recorded=Number(b.refunded_amount_pence||0);
   const {data:ops=[],error:oe}=await db.from('refund_operations').select('amount_pence').eq('booking_id',b.id);
   if(oe)throw oe;
   const audited=(ops||[]).reduce((sum,x)=>sum+Number(x.amount_pence||0),0);
   let verified=Math.max(recorded,audited);

   // If our local audit rows did not catch the refund, verify it against Stripe.
   if(amount>0&&verified<amount&&b.stripe_payment_intent_id){
    stripe ||= getStripe();
    try{
     const pi=await stripe.paymentIntents.retrieve(b.stripe_payment_intent_id,{expand:['latest_charge']});
     const charge=pi?.latest_charge;
     if(charge&&typeof charge==='object')verified=Math.max(verified,Number(charge.amount_refunded||0));
     else if(typeof charge==='string'){
      const ch=await stripe.charges.retrieve(charge);
      verified=Math.max(verified,Number(ch.amount_refunded||0));
     }
    }catch(err){
     console.warn('Could not verify Stripe refund for test booking',b.id,err?.message);
    }
   }

   if(amount>0&&verified>=amount){
    const {error:ue}=await db.from('bookings').update({
     payment_status:'refunded',refunded_amount_pence:verified,updated_at:new Date().toISOString()
    }).eq('id',b.id);
    if(ue)throw ue;
    continue;
   }

   // A paid £1-or-less test booking with no Stripe payment intent is only a local/manual
   // test record. The owner has already explicitly chosen permanent test-data deletion,
   // so void the local payment marker before the protected delete RPC runs. Real Stripe
   // money remains protected and must still be refunded first.
   if(!b.stripe_payment_intent_id){
    const {error:ue}=await db.from('bookings').update({
     payment_status:'unpaid',payment_method:'manual_voided',updated_at:new Date().toISOString()
    }).eq('id',b.id);
    if(ue)throw ue;
   }
  }

  const {data,error}=await db.rpc('delete_test_customer',{p_customer_id:id});
  if(error){
   const m=String(error.message||'');
   if(m.includes('customer_not_found'))return NextResponse.json({error:'This customer no longer exists.'},{status:404});
   if(m.includes('real_booking_exists'))return NextResponse.json({error:'This artist has a booking over £1, so they cannot be hard-deleted as test data.'},{status:409});
   if(m.includes('paid_test_booking_exists'))return NextResponse.json({error:'This test booking still appears paid. If you already refunded it, check the Stripe refund has completed, then try delete again.'},{status:409});
   throw error;
  }
  return NextResponse.json({ok:true,result:data});
 }catch(e){
  console.error('Delete test customer failed',e);
  return NextResponse.json({error:e.message||'Could not delete customer.'},{status:500});
 }
}