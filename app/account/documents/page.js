import ReceiptActions from '../../../components/ReceiptActions';
import {sessionPrice} from '../../../lib/sessionPrice';
import {receiptEligible} from '../../../lib/receiptModel';
import Link from 'next/link';
import {requireCustomer} from '../../../lib/customerAuth';
import {getAdminDb} from '../../../lib/supabase';
import DocumentActions from '../../../components/DocumentActions';
export const dynamic='force-dynamic';
export default async function Documents({searchParams}){
 const {customer}=await requireCustomer(),sp=await searchParams,offset=Math.max(0,Math.floor(Number(sp?.page)||0))*25,db=getAdminDb();
 const [{data:bookings,error:bError},{data:quotes,error:qError},{data:payments,error:pError},{data:mixes,error:mError}]=await Promise.all([
 db.from('bookings').select('*').eq('customer_id',customer.id).order('booking_date',{ascending:false}).range(offset,offset+24),
 db.from('studio_projects').select('id,title,quote_revision').eq('email',customer.email).order('created_at',{ascending:false}).range(offset,offset+24),
 db.from('studio_payments').select('*').eq('customer_id',customer.id).in('status',['paid','part_refunded','refunded']).neq('kind','gift').order('created_at',{ascending:false}).range(offset,offset+24),
 db.from('mix_jobs').select('id,track_title,paid_amount_pence').eq('customer_id',customer.id).gt('paid_amount_pence',0).order('created_at',{ascending:false}).range(offset,offset+24)]);
 if(bError||qError||pError||mError)throw new Error('Could not load documents. Please retry.');
 const {data:sent,error:sentError}=quotes.length?await db.from('project_quote_emails').select('project_id,revision').in('project_id',quotes.map(p=>p.id)).eq('status','sent'):{data:[]};if(sentError)throw sentError;const visibleQuotes=quotes.filter(p=>sent.some(s=>s.project_id===p.id));
 return <main className="customerPortal"><header className="portalTop"><Link href="/account">← My Studio</Link></header><section className="portalHero compact"><p className="eyebrow">Your paperwork</p><h1>Quotes &amp; receipts.</h1><p>Download current documents or an earlier saved version.</p></section><section className="portalSection"><h2>Session invoices &amp; receipts</h2>{bookings.map(b=><article key={b.id}><h3>{b.service_name} · {b.booking_date}</h3>{(!receiptEligible('booking',b)||sessionPrice(b).due>0)&&<DocumentActions id={b.id}/>} {receiptEligible('booking',b)&&<ReceiptActions id={b.id}/>}</article>)}{!bookings.length&&<p>No sessions on this page.</p>}<h2>Other payment receipts</h2>{payments.filter(p=>receiptEligible('studio_payment',p)).map(p=><article key={p.id}><h3>{p.description}</h3><ReceiptActions source="studio_payment" id={p.id}/></article>)}{mixes.map(m=><article key={m.id}><h3>{m.track_title}</h3><ReceiptActions source="mix_job" id={m.id}/></article>)}<h2>Project quotes</h2>{visibleQuotes.map(p=><article key={p.id}><h3>{p.title}</h3><DocumentActions source="project" id={p.id}/></article>)}{!visibleQuotes.length&&<p>No sent quotes on this page.</p>}<div className="actions">{offset>0&&<Link href={`/account/documents?page=${offset/25-1}`}>← Previous</Link>}{(bookings.length===25||quotes.length===25||payments.length===25||mixes.length===25)&&<Link href={`/account/documents?page=${offset/25+1}`}>Next →</Link>}</div></section></main>;
}
