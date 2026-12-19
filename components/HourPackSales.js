import Link from 'next/link';
import {formatGBP} from '../lib/services';
import {loadHourPackSales} from '../lib/hourPackSales';

const dateTime=(value,withTime=false)=>value?new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'short',year:'numeric',...(withTime?{hour:'2-digit',minute:'2-digit'}:{}),timeZone:'Europe/London'}).format(new Date(value)):'—';

export default async function HourPackSales({db,page=1,size=8,full=false}){
 let result;
 try{result=await loadHourPackSales(db,{page,size});}
 catch(error){console.error('Hour pack history unavailable',error?.message||error);return <section className="engSection"><h2>Hour-pack purchases</h2><p role="alert">Purchase history could not load. Please refresh.</p></section>;}
 const {sales,count}=result;
 return <section className="engSection" id="hour-packs">
  <div className="engSectionHead"><div><h2>Hour-pack purchases</h2><p>Paid studio passes, prepaid hours and gifts — even before a date is booked.</p></div>{!full&&<Link className="textLink" href="/admin/payments/hour-packs">View all ({count}) →</Link>}</div>
  <div className="engArtistList">
  {sales.length?sales.map(p=><article key={p.id} className="engArtistRow paymentRow" style={{alignItems:'start'}}>
   <div className="engAvatar">{Number(p.hours_credit)}h</div>
   <div style={{minWidth:0,overflowWrap:'anywhere'}}>
    <b>{p.customers?.artist_name||p.customers?.full_name||'Customer'}</b>
    {p.customers?.email&&<small data-sensitive="contact">{p.customers.email}</small>}
    <small>{p.description} · {dateTime(p.paid_at||p.created_at,true)} UK</small>
    <small className={p.fulfilment.warning?'dueText':'paidText'}>{p.fulfilment.label}{p.fulfilment.remaining!==null?` · ${Number(p.pass.hours_spent)}h used · ${p.fulfilment.remaining}h remaining`:''}</small>
    {p.pass&&<small>Expiry · {dateTime(p.pass.expires_at,true)} UK</small>}
    {p.customer_id&&<Link className="textLink" href={`/admin/artists/${p.customer_id}`}>Client &amp; credit balance →</Link>}
   </div>
   <div style={{textAlign:'right',whiteSpace:'nowrap'}}><b data-sensitive="financial">{formatGBP(p.amount_pence)}</b><small className="paidText">{p.refunded_amount_pence>0?'Refund recorded':'Paid'}</small></div>
  </article>):<div className="engEmptyState"><b>{page===1?'No paid hour packs yet.':'No purchases on this page.'}</b></div>}
  </div>
  {full&&<div className="engSectionHead" style={{marginTop:16,flexWrap:'wrap'}}><span className="muted">{count?Math.min((page-1)*size+1,count):0}–{Math.min(page*size,count)} of {count} paid purchases</span><div style={{display:'flex',gap:12}}>{page>1&&<Link className="button outline small" href={`/admin/payments/hour-packs?page=${page-1}`}>Previous</Link>}{page*size<count&&<Link className="button outline small" href={`/admin/payments/hour-packs?page=${page+1}`}>Next</Link>}</div></div>}
 </section>;
}
