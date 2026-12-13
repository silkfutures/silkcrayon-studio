import assert from 'node:assert/strict';
import {receiptEligible,receiptModel} from '../lib/receiptModel.js';
import {renderDocumentPdf} from '../lib/documentPdf.js';
import {storeDocumentSnapshot} from '../lib/documents.js';
import {documentEmail} from '../lib/documentEmail.js';
import {writeFileSync} from 'node:fs';

const customer={id:'c1',full_name:'Example Artist',email:'example@example.test'};
const booking={id:'b1',customer_id:customer.id,amount_pence:15000,amount_paid_pence:5000,payment_status:'unpaid',payment_method:'bank_transfer',booking_date:'2026-12-10',start_time:'10:00',end_time:'13:00',duration_minutes:180,service_name:'Vocal recording'};
const deposit={id:'p1',customer_id:customer.id,booking_id:booking.id,amount_pence:5000,kind:'session',payment_category:'deposit',payment_method:'bank_transfer',paid_at:'2026-12-01T10:00:00Z',status:'paid',description:'Deposit'};
let d=receiptModel('booking',booking,customer);
assert.equal(d.kind,'receipt');assert.equal(d.received,5000);assert.equal(d.due,10000);assert.equal(d.terms,'Part payment');
assert.match(documentEmail({snapshot:d,number:'R-1'}).html,/outstanding balance is <b>£100.00/);
assert(!receiptEligible('booking',{...booking,amount_paid_pence:0}));
assert(!receiptEligible('booking',{...booking,payment_method:'manual_voided'}));
assert(!receiptEligible('booking',{...booking,payment_method:'credits'}));
assert(!receiptEligible('booking',{...booking,project_id:'project'}));
assert.equal(receiptModel('booking',{...booking,amount_paid_pence:15000,payment_status:'paid'},customer).due,0);
const transaction=receiptModel('studio_payment',deposit,customer,booking);
assert.equal(transaction.receiptScope,'transaction');assert.equal(transaction.received,5000);assert.match(transaction.sections[1].text,/Outstanding: £100.00/);
assert.equal(receiptModel('studio_payment',{...deposit,status:'part_refunded',refunded_amount_pence:2000},customer).refund,2000);
assert(!receiptEligible('studio_payment',{...deposit,status:'pending'}));
assert(!receiptEligible('studio_payment',{...deposit,kind:'gift'}));
assert(!receiptEligible('studio_payment',{...deposit,payment_category:'project_deposit'}));
assert(!receiptEligible('studio_payment',{...deposit,payment_category:'invoice_session'}));
assert.equal(receiptModel('mix_job',{id:'m',quoted_amount_pence:20000,paid_amount_pence:6000,track_title:'Track'},customer).due,14000);
for(const [name,snapshot] of [['session',d],['deposit',transaction]]){
 const bytes=await renderDocumentPdf({number:'SC-R-000001',created_at:'2026-12-13',snapshot});
 assert.equal(bytes.subarray(0,4).toString(),'%PDF');writeFileSync('/tmp/sc-receipt-'+name+'.pdf',bytes);
}
// Reuse the same saved snapshot and reference on resend; a changed snapshot creates a new version.
const rows=[];let filters={},inserted=null;
const db={from(table){filters={};inserted=null;const q={select(){return q},eq(k,v){filters[k]=v;return q},insert(v){inserted=v;return q},async maybeSingle(){return {data:table==='studio_documents'?rows.find(r=>r.fingerprint===filters.fingerprint):null}},async single(){const row={id:rows.length+1,...inserted};rows.push(row);return {data:row}}};return q}};
const first=await storeDocumentSnapshot(db,'studio_payment','p1',transaction);
const second=await storeDocumentSnapshot(db,'studio_payment','p1',transaction);
assert.equal(first.number,second.number);assert.equal(rows.length,1);
const updated=await storeDocumentSnapshot(db,'studio_payment','p1',{...transaction,refund:1000});assert.notEqual(updated.number,first.number);
console.log('Native receipts: deposit, outstanding balance, refunds, excluded payments, PDF generation and stable reference passed.');

// Execute the actual API route with mocked DB/auth/mail boundaries.
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
let staff=null,customerContext=null,mailCalls=0,loadedCalls=0;
const id='aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
const record={id,customer_id:'c1'},receipt={id:1,number:'SC-R-000001',kind:'receipt',snapshot:{customer:{email:customer.email}}};
const bindings={
 'next/server':{NextResponse:{json:(body,opts)=>({body,status:opts?.status||200})}},
 auth:{getStaffContext:async()=>staff},
 customerAuth:{getCustomerContext:async()=>customerContext},
 supabase:{getAdminDb:()=>({})},
 receipts:{loadReceipt:async()=>{loadedCalls++;return {record,customer}},ensureReceipt:async()=>receipt,sendReceipt:async()=>{mailCalls++;return {ok:true,number:receipt.number}},receiptMailSource:()=>''},
 documentNumber:await import('../lib/documentNumber.js'),
 documentPdf:{renderDocumentPdf:async()=>Buffer.from('%PDF')},
};
const ctx=vm.createContext({console,URL,Response,Buffer});
const mod=new vm.SourceTextModule(readFileSync(new URL('../app/api/receipts/[source]/[id]/route.js',import.meta.url),'utf8'),{context:ctx});
await mod.link(async spec=>{const v=bindings[spec]||bindings[spec.split('/').at(-1)];const m=new vm.SyntheticModule(Object.keys(v),function(){for(const [key,value] of Object.entries(v))this.setExport(key,value)},{context:ctx});await m.link(()=>{});await m.evaluate();return m;});await mod.evaluate();
const req=origin=>({url:'https://studio.test/api/receipts/booking/'+id,headers:new Headers({origin})});
const params={params:Promise.resolve({source:'booking',id})};
assert.equal((await mod.namespace.GET(req('https://studio.test'),params)).status,401);assert.equal(loadedCalls,0);
staff={user:{id:'e1'},profile:{role:'engineer'}};assert.equal((await mod.namespace.POST(req('https://studio.test'),params)).status,403);
staff=null;customerContext={customer:{id:'other'}};assert.equal((await mod.namespace.GET(req('https://studio.test'),params)).status,404);
customerContext={customer:{id:'c1'}};assert.equal((await mod.namespace.GET(req('https://studio.test'),params)).status,200);assert.equal((await mod.namespace.POST(req('https://studio.test'),params)).status,403);
staff={user:{id:'o1'},profile:{role:'owner'}};assert.equal((await mod.namespace.POST(req('https://evil.test'),params)).status,403);assert.equal(mailCalls,0);
assert.equal((await mod.namespace.POST(req('https://studio.test'),params)).status,200);assert.equal(mailCalls,1);
console.log('Receipt API: authentication, owner-only sends, customer ownership and CSRF protection passed.');
