import {bookingDocumentModel,documentSeller} from './documentModel.js';
import {sessionPrice} from './sessionPrice.js';
import {receiptRows} from './receiptRows.js';

export const receiptTables={booking:'bookings',studio_payment:'studio_payments',mix_job:'mix_jobs'};
const money=n=>`£${(Number(n||0)/100).toFixed(2)}`;
export function receiptEligible(source,record){
 if(!record)return false;
 if(source==='booking')return record.payment_method!=='manual_voided'&&sessionPrice(record).gross>0;
 if(source==='mix_job')return Number(record.paid_amount_pence)>0;
 return source==='studio_payment'&&['paid','part_refunded','refunded'].includes(record.status)&&Number(record.amount_pence)>0&&record.kind!=='gift'&&!record.invoice_id&&!/^(project_|invoice)/.test(record.payment_category||'');
}
export function receiptModel(source,record,customer={},booking=null){
 if(!receiptEligible(source,record))throw new Error('No eligible recorded payment.');
 if(source==='booking'){
  const model=bookingDocumentModel(record,customer);
  // A deposit is evidence of payment, not a paid-in-full invoice.
  return model.kind==='receipt'&&!model.refund?model:{...model,kind:'receipt',terms:model.refund?(model.due?'Balance outstanding':'Refund recorded'):'Part payment',dueDate:null};
 }
 const isMix=source==='mix_job';
 const row=isMix?null:receiptRows(booking?[booking]:[],[record]).find(x=>x.source==='studio_payment'&&x.id===record.id);
 const received=isMix?Number(record.paid_amount_pence):row.amount;
 const refund=isMix?0:row.refund;
 const total=isMix?Math.max(0,Number(record.quoted_amount_pence||0)):received;
 const due=isMix?Math.max(0,total-received):0;
 const title=isMix?(record.track_title||'Mix / master job'):(record.description||'Studio payment');
 const paymentDate=record.paid_at?String(record.paid_at).slice(0,10):null;
 const method=record.payment_method||(record.stripe_payment_intent_id||record.stripe_checkout_session_id?'stripe':'not recorded');
 const sections=[{title:'Payment details',text:`Payment method: ${method.replaceAll('_',' ')}. ${paymentDate?'Payment received on '+paymentDate+'.':'Original payment date not recorded.'}${refund?' Net retained: '+money(received-refund)+'.':''}`}];
 if(booking&&record.payment_category!=='extra_time'){
  const p=sessionPrice(booking);
  sections.push({title:'Related session',text:`${booking.service_name||'Studio session'} · ${booking.booking_date}. Session total: ${money(p.agreed)}. Total recorded less refunds: ${money(p.received)}. Outstanding: ${money(p.due)}. This receipt is for this individual transaction only.`});
 }
 if(isMix)sections.push({title:'Mix payments',text:'This is a summary of recorded payments against this mix, not a new charge.'});
 return {kind:'receipt',receiptScope:isMix?'summary':'transaction',seller:documentSeller(),customer:{name:customer.full_name||customer.artist_name||'Customer',artist:customer.artist_name||'',email:customer.email||''},title,reference:record.id,
  serviceDate:booking?.booking_date||null,lines:[{label:title,pence:total}],rows:[{date:paymentDate||'',service:isMix?'Mix / master':'Studio payment',description:title,qty:1,rate:total,amount:total}],total,received,refund,due,method,terms:due?'Part payment':refund?'Refund recorded':'Paid',sections};
}
