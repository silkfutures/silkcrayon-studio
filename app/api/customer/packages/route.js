import {recordingOfferActive,discountedCheckoutClosing,RECORDING_OFFER_END_MS,PRICING_TRANSITION_MESSAGE} from '../../../../lib/recordingOffer';
import {studioPassPrice,studioPassComparisonPrice} from "../../../../lib/studioPassPricing";
import { NextResponse } from 'next/server';
import { getCustomerContext } from '../../../../lib/customerAuth';
import { getAdminDb } from '../../../../lib/supabase';
import { getStripe } from '../../../../lib/stripe';
export async function POST(req){try{
 const ctx=await getCustomerContext();if(!ctx)return NextResponse.json({error:'Sign in again.'},{status:401});
 const b=await req.json();if(![4,8].includes(Number(b.hours)))return NextResponse.json({error:'Package not found.'},{status:400});
 const priceNow=Date.now(),cutoffApplies=recordingOfferActive(priceNow);
 if(cutoffApplies&&discountedCheckoutClosing(priceNow))return NextResponse.json({error:PRICING_TRANSITION_MESSAGE},{status:409});
 const p={hours:Number(b.hours),amount:studioPassPrice(Number(b.hours),priceNow),listAmount:studioPassComparisonPrice(Number(b.hours),priceNow),label:`${b.hours}-hour 30-day Studio Pass`};
 const db=getAdminDb();

 const {data:payment,error}=await db.from('studio_payments').insert({customer_id:ctx.customer.id,kind:'package',description:p.label,amount_pence:p.amount,list_amount_pence:p.listAmount,discount_code:null,discount_amount_pence:p.listAmount-p.amount,hours_credit:p.hours,status:'pending',created_by_name:'Customer portal'}).select().single();if(error)throw error;
 const stripe=getStripe(),configured=String(process.env.NEXT_PUBLIC_SITE_URL||'').trim().replace(/\/$/,'');const base=(!configured||/silkcrayon-studio\.vercel\.app/i.test(configured))?'https://silkcrayon.com':configured;
 const session=await stripe.checkout.sessions.create({...(cutoffApplies?{expires_at:Math.min(RECORDING_OFFER_END_MS/1000,Math.ceil(Date.now()/1000)+31*60)}:{}),mode:'payment',invoice_creation:{enabled:true},customer_email:ctx.customer.email,client_reference_id:payment.id,metadata:{studio_payment_id:payment.id,customer_id:ctx.customer.id,payment_kind:'studio_pass',hours_credit:String(p.hours),offer_code:''},line_items:[{quantity:1,price_data:{currency:'gbp',unit_amount:p.amount,product_data:{name:`Silkcrayon — ${p.hours}-Hour Studio Pass`,description:`${p.hours} prepaid studio hours. Engineer included. Use within 30 days.`}}}],success_url:`${base}/studio-pass?paid=1&session_id={CHECKOUT_SESSION_ID}`,cancel_url:`${base}/account?package=cancelled`});
 await db.from('studio_payments').update({stripe_checkout_session_id:session.id}).eq('id',payment.id);return NextResponse.json({url:session.url});
}catch(e){return NextResponse.json({error:e.message||'Could not create package payment.'},{status:500})}}
