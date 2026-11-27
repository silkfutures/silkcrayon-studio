export const metadata={robots:{index:false,follow:false}};
import Link from "next/link";
import {formatUkDate} from "../../../lib/dates";
import {getStripe} from "../../../lib/stripe";
import {getAdminDb} from "../../../lib/supabase";
export const dynamic="force-dynamic";
function t(v){return String(v||"").slice(0,5)}

export default async function Success({searchParams}){
 const {session_id}=await searchParams;let b=null,first=false,paid=false,balancePaid=false;
 if(session_id){try{
  const session=await getStripe().checkout.sessions.retrieve(session_id),id=session.metadata?.booking_id;
  if(session.payment_status==="paid"&&session.metadata?.payment_kind==='session_price_adjustment')balancePaid=true;
  if(session.payment_status==="paid"&&id&&!balancePaid){
   const db=getAdminDb();const {data}=await db.from("bookings").select("*,customers(full_name,email,artist_name)").eq("id",id).single();
   if(data?.payment_status==="paid"&&["confirmed","completed"].includes(data.status)&&data.stripe_checkout_session_id===session.id){b=data;paid=true;}
   if(data?.customer_id){const {count}=await db.from("bookings").select("id",{count:"exact",head:true}).eq("customer_id",data.customer_id).in("status",["confirmed","completed"]);first=(count||0)<=1;}
  }
 }catch{}}
 if(balancePaid)return <main className="successPage"><div className="successWrap"><h1>Payment received.</h1><p className="successLead">Your session balance payment was received.</p><Link className="button primary" href="/account">Open My Studio →</Link></div></main>;
 const maps=process.env.STUDIO_MAP_URL||"https://www.google.com/maps/search/?api=1&query=Silkcrayon+Studios+Cardiff+Bay";
 return <main className="successPage"><div className="successWrap">
  <p className="eyebrow">Booking status</p><h1>{paid ? "You’re booked in." : "Awaiting confirmation"}</h1>
  {b?<><div className="successDetails"><div><small>SESSION</small><strong>{b.service_name}</strong></div><div><small>DATE</small><strong>{formatUkDate(b.booking_date)}</strong></div><div><small>TIME</small><strong>{t(b.start_time)}–{t(b.end_time)}</strong></div><div><small>PAYMENT</small><strong>£{(Number(b.amount_pence||0)/100).toFixed(2)} · Paid</strong></div></div><p className="successLead">We’ve sent your confirmation and everything you need to know to <b>{b.customers?.email}</b>.</p>{first&&<div className="firstVisit"><span>FIRST TIME?</span><h2>Your first Silkcrayon session.</h2><p>Arrive 5–10 minutes early and bring any beats, stems, references or files you need. Your engineer will get you settled and ready to create.</p></div>}<div className="successActions"><Link className="button primary" href="/account/login">Open My Studio →</Link><a className="button outline" href={maps} target="_blank" rel="noreferrer">Get directions</a></div><p className="bookingRef">Booking reference · {String(b.id).slice(0,8).toUpperCase()}</p></>:<p className="successLead">Your booking is not yet confirmed. If you have paid, refresh shortly while we verify your payment.</p>}
  <Link className="successHome" href="/">← Back to Silkcrayon</Link>
 </div></main>;
}
