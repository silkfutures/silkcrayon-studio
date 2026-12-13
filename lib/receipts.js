import {receiptEligible,receiptModel,receiptTables} from './receiptModel.js';
import {storeDocumentSnapshot} from './documents.js';
import {renderDocumentPdf} from './documentPdf.js';
import {documentFilename} from './documentNumber.js';
import {documentEmail} from './documentEmail.js';
import {sendEmail} from './notifications.js';

export async function loadReceipt(db,source,id){
 if(!Object.hasOwn(receiptTables,source))return null;
 const {data:record,error}=await db.from(receiptTables[source]).select('*,customers(*)').eq('id',id).maybeSingle();
 if(error)throw error;
 if(!receiptEligible(source,record))return null;
 let booking=null;
 if(source==='studio_payment'&&record.booking_id){
  const {data,error}=await db.from('bookings').select('*').eq('id',record.booking_id).eq('customer_id',record.customer_id).maybeSingle();
  if(error)throw error;
  booking=data;
 }
 return {record,customer:record.customers||{},booking};
}
export async function ensureReceipt(db,source,x){
 return storeDocumentSnapshot(db,source,x.record.id,receiptModel(source,x.record,x.customer,x.booking));
}
export const receiptMailSource=(doc,automatic=false)=>`${automatic?'Auto receipt':'Receipt'} · ${doc.id} · ${doc.number}`;
export async function sendReceipt(db,source,x,{automatic=false,actor=null}={}){
 if(!x.customer.email)return {ok:false,error:'No customer email recorded.'};
 const doc=await ensureReceipt(db,source,x);
 const mailSource=receiptMailSource(doc,automatic);
 if(automatic){
  const {data,error}=await db.from('message_activity').select('id').eq('source',mailSource).in('status',['sent','sending']).limit(1);
  if(error)throw error;
  if(data?.length)return {ok:true,duplicate:true};
 }
 const bytes=await renderDocumentPdf(doc);
 const result=await sendEmail({to:x.customer.email,...documentEmail(doc),attachments:[{filename:documentFilename(doc),content:bytes.toString('base64'),content_type:'application/pdf'}],source:mailSource,actor:actor||{role:'system'}});
 return {...result,number:doc.number};
}
// Payment fulfillment must never fail just because sending its receipt failed.
export async function autoReceipt(db,source,id){
 try{const x=await loadReceipt(db,source,id);if(!x)return;
  const result=await sendReceipt(db,source,x,{automatic:true});
  if(!result.ok)console.error('Automatic receipt not sent',source,id,result.error);
 }catch(e){console.error('Automatic receipt failed',source,id,e?.message||e);}
}
