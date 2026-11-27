import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {sessionPrice,defaultAdjustmentNotification,priceInPence} from '../lib/sessionPrice.js';
import {expireSessionCheckout} from '../lib/sessionCheckout.js';
import {receiptRows,receiptNet} from '../lib/receiptRows.js';
import {formatGBP} from '../lib/services.js';

const id='7b5554dc-15cc-4d7b-b33c-db9f984cd532';
const revision='7bd1a071-c622-49b7-b09b-7141fd633310';
const stamp='2026-11-27T10:00:00+00:00';
const base={id,amount_pence:15000,payment_method:'stripe',status:'confirmed',payment_status:'unpaid',
 amount_paid_pence:0,updated_at:stamp,booking_date:'2026-10-01',customers:{id:'artist',email:'qa@example.test'}};

const source=readFileSync(new URL('../app/api/admin/bookings/[id]/price/route.js',import.meta.url),'utf8');
async function edit(booking,{role='owner',amount='130',notify,checkoutStatus='open',stale=false,crossSite=false,pendingCheckout=null}={}){
 const calls={expired:[],email:[]};
 const db={
  from(table){const q={select(){return q},eq(){return q},maybeSingle:async()=>({data:booking}),
   then(resolve,reject){return Promise.resolve({data:table==='studio_payments'&&pendingCheckout?[pendingCheckout]:[]}).then(resolve,reject)}};
   return q;},
  async rpc(_name,args){calls.saved=args;return {data:{...booking,original_amount_pence:booking.amount_pence,amount_pence:args.p_price}}}
 };
 const stripe={checkout:{sessions:{
  retrieve:async id=>({id,status:checkoutStatus,payment_status:checkoutStatus==='complete'?'paid':'unpaid'}),
  expire:async id=>calls.expired.push(id),
 }},refunds:{create(){assert.fail('Price adjustment must not issue a refund');}}};
 const deps={
  'node:crypto':{randomUUID:()=>revision},'next/server':{NextResponse:{json:(data,options)=>({data,status:options.status})}},
  auth:{getStaffContext:async()=>role?{user:{id:'staff'},profile:{role}}:null},
  supabase:{getAdminDb:()=>db},stripe:{getStripe:()=>stripe},
  sessionCheckout:{expireSessionCheckout},sessionPrice:{sessionPrice,defaultAdjustmentNotification,priceInPence},
  dates:{formatUkDate:value=>value},services:{formatGBP},
  notifications:{sendLoggedNotification:async message=>{calls.email.push(message);return {ok:true}}},
 };
 const context=vm.createContext({console,process,Date,URL});
 const module=new vm.SourceTextModule(source,{context});
 await module.link(name=>{
  const exports=deps[name]||deps[name.split('/').at(-1)];
  assert.ok(exports,name);
  return new vm.SyntheticModule(Object.keys(exports),function(){
   for(const [key,value] of Object.entries(exports))this.setExport(key,value);
  },{context});
 });
 await module.evaluate();
 const reply=await module.namespace.PATCH({
  headers:new Headers(crossSite?{'sec-fetch-site':'cross-site'}:{}),
  json:async()=>({amount,reason:'Agreed with artist',notify,expectedUpdatedAt:stale?'old':stamp}),
 },{params:Promise.resolve({id})});
 return {...reply,calls};
}

const unpaid=await edit({...base,stripe_checkout_session_id:'cs_old'});
assert.equal(unpaid.status,200);
assert.equal(unpaid.data.price.due,13000);
assert.deepEqual(unpaid.calls.expired,['cs_old']);
assert.match(unpaid.calls.email[0].html,/Pay the revised balance of £130/);
assert.equal(unpaid.calls.saved.p_actor,'staff');
assert.equal(unpaid.calls.saved.p_reason,'Agreed with artist');
assert.match(unpaid.data.url,new RegExp(revision));

const paid={...base,payment_status:'paid',amount_paid_pence:15000,status:'completed'};
const lowered=await edit(paid);
assert.equal(lowered.data.price.overpaid,2000);
assert.equal(lowered.data.price.gross,15000);
assert.equal(lowered.calls.email.length,0);
assert.equal(lowered.data.url,null);
assert.equal(receiptNet(receiptRows([{...paid, amount_pence:13000, original_amount_pence:15000}],[])),15000);
const raised=await edit(paid,{amount:'170'});
assert.equal(raised.data.price.due,2000);
assert.equal(raised.calls.email.length,0);
assert.ok(raised.data.url);
assert.equal((await edit(paid,{amount:'170',notify:true})).calls.email.length,1);

const partial={...base,amount_paid_pence:5000};
const reduced=await edit(partial,{pendingCheckout:{id:'p1',stripe_checkout_session_id:'cs_balance'}});
assert.equal(reduced.data.price.due,8000);
assert.deepEqual(reduced.calls.expired,['cs_balance']);
assert.match(reduced.calls.email[0].html,/£80/);
const suppressed=await edit(partial,{notify:false});
assert.equal(suppressed.calls.email.length,0);
const deposit={id:'deposit',booking_id:id,status:'paid',payment_category:'deposit',amount_pence:5000};
const topup={id:'topup',booking_id:id,status:'paid',payment_category:'price_adjustment',amount_pence:8000};
assert.equal(receiptNet(receiptRows([{...partial,amount_pence:13000,amount_paid_pence:13000,original_amount_pence:15000,payment_status:'paid'}],[deposit,topup])),13000);
assert.equal((await edit(base,{role:'engineer'})).status,403);
assert.equal((await edit(base,{role:null})).status,403);
assert.equal((await edit(base,{crossSite:true})).status,403);
assert.equal((await edit(base,{stale:true})).status,409);
assert.equal((await edit(base,{amount:'130.555'})).status,400);
assert.equal((await edit({...base,stripe_checkout_session_id:'cs_race'},{checkoutStatus:'complete'})).status,409);
console.log('Session price adjustments: paid, unpaid and partial, precise balances, receipts, notification defaults and overrides, authorization, tamper checks and Stripe expiry races passed.');
