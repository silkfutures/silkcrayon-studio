import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {describePack,loadHourPacks} from '../lib/hourPacks.js';
import {hourPackFulfilment} from '../lib/hourPackSales.js';
import {packTime} from '../lib/dates.js';
import {paidStudioStoreCheckout} from '../lib/studioGift.js';

const now=Date.parse('2026-12-19T11:00:00Z');
const pass={payment_id:'sale',hours_purchased:'4.00',hours_spent:'0.00',expires_at:'2027-01-18T10:00:00Z',expired_at:null};
const ledger=[{payment_id:'sale',hours_delta:'4.00'}];
const customer={full_name:'Test Artist',email:'test@example.test',credit_ledger:ledger,studio_pass_purchases:[pass]};
const sale={id:'sale',kind:'package',description:'4-hour 30-day Studio Pass',status:'paid',customer_id:'client',customers:customer,
  amount_pence:18000,hours_credit:'4.00',paid_at:'2026-12-19T10:00:00Z',created_at:'2026-12-19T09:59:00Z'};
function pack(patch={},at=now){
  const payment={...sale,...patch};
  const pass=payment.customers?.studio_pass_purchases[0];
  const fulfilment=hourPackFulfilment(payment,payment.customers?.credit_ledger||[],pass,at);
  return describePack({...payment,pass,fulfilment});
}
assert.equal(pack().state,'Unused');
assert.equal(pack().date,sale.paid_at);
assert.equal(pack().remaining,4);

assert.equal(pack().amount,18000);
assert.equal(pack().expiresAt,pass.expires_at);
assert.equal(pack().estimated,false);
assert.match(packTime('2027-06-01T09:30:00Z'),/10:30/);
assert.equal(pack({paid_at:null}).estimated,true);
for(const status of ['pending','expired','cancelled','failed'])assert.equal(pack({status}),null);

assert.equal(pack({voided_at:sale.paid_at}),null);
assert.equal(pack({hours_credit:0}),null);
assert.equal(pack({status:'refunded'}),null);
assert.equal(pack({refunded_amount_pence:18000}).state,'Refunded');
assert.equal(pack({refunded_amount_pence:5000}).state,'Part refunded');
assert.equal(pack({customers:null}).state,'Check credit');
assert.equal(pack({customers:{...customer,credit_ledger:[]}}).state,'Check credit');
assert.equal(pack({customers:{...customer,studio_pass_purchases:[]}}).state,'Check credit');
const later=pack({},Date.parse(pass.expires_at));
assert.equal(later.state,'Expired');

assert.equal(later.remaining,0);
function used(hours){
  return pack({customers:{...customer,studio_pass_purchases:[{...pass,hours_spent:hours}],credit_ledger:[...ledger,{hours_delta:-hours}]}});
}
assert.equal(used(2).state,'Part used');
assert.equal(used(2).remaining,2);
assert.equal(used(4).state,'Used up');
const pooled=pack({description:'Prepaid hours',customers:{...customer,studio_pass_purchases:[],credit_ledger:[...ledger,{hours_delta:8},{hours_delta:-2}]}});
assert.equal(pooled.state,'Credited');

assert.equal(pooled.remaining,null);

const reads=[];
const db={from(table){
  const result={data:table==='credit_ledger'?ledger:[pass]};
  const q={select(fields){assert(!/stripe_|token/.test(fields));return q;},in(){return result;},gt(){return q;},is(){return q;},
    eq(key,value){if(key==='customer_id')assert.equal(value,'client');return q;},
    order(){return q;},range(a,b){reads.push([a,b]);return {count:201,data:Array.from({length:a?1:200},(_,i)=>({...sale,id:'order'+(a+i)}))}}};
  return q;
}};
assert.equal((await loadHourPacks(db,{customerId:'client'})).length,201);
assert.deepEqual(reads,[[0,199],[200,399]]);
const session={status:'complete',payment_status:'paid',metadata:{studio_payment_id:'sale',payment_kind:'hours',hours_credit:'10'}};
const stripe={checkout:{sessions:{retrieve:async()=>session}}};
assert.equal((await paidStudioStoreCheckout(stripe,'cs_test_return','hours')).hours,10);
assert.equal(await paidStudioStoreCheckout(stripe,'cs_test_return','studio_pass'),null);
session.payment_status='unpaid';
assert.equal(await paidStudioStoreCheckout(stripe,'cs_test_return','hours'),null);

const source=path=>readFileSync(new URL(path,import.meta.url),'utf8');
const page=source('../app/admin/payments/hour-packs/page.js');
assert.ok(page.indexOf('await requireOwner()')>=0 && page.indexOf('await requireOwner()')<page.indexOf('await loadHourPacks('));
assert.match(source('../app/admin/engineer/page.js'),/owner&&<Suspense[^>]*><HourPackSales/);
assert.match(source('../app/account/book/page.js'),/redirect\('\/account\/login\?next=\/account\/book'\)/);
assert.match(source('../app/api/customer/credits-booking/route.js'),/getCustomerContext\(\)/);
assert.match(source('../app/booking/page.js'),/BookingModeChooser/);
assert.match(source('../components/BookingModeChooser.js'),/href="\/account\/book"/);

async function login(next,known=true,blocked=false){
  let mail;
  const db={from(){
    const q={select(){return q;},eq(){return q;},is(){return q;},delete(){return q;},insert(){return {};},
      maybeSingle:async()=>({data:known?{id:'client',email:'test@example.test'}:null})};
    return q;
  }};
  const modules={
    'next/server':{NextResponse:{redirect:(url,status)=>({url,status})}},
    '../../../../lib/publicFormGuard':{publicFormGuard:async()=>blocked?{status:429}:null},
    '../../../../lib/supabase':{getAdminDb:()=>db},
    '../../../../lib/customerAuth':{newToken:()=> 'example',tokenHash:()=> 'hash'},
    '../../../../lib/notifications':{sendEmail:async msg=>{mail=msg;return {ok:true}},customerAccessEmail:(c,url)=>({url:new URL(url)})},
    '../../../../lib/rateLimit':{rateLimit:async()=>true}
  };
  const context=vm.createContext({console,URL,process:{env:{NEXT_PUBLIC_SITE_URL:'https://studio.test/'}}});
  const route=new vm.SourceTextModule(source('../app/api/customer/access/route.js'),{context});
  await route.link(key=>{
    const items=modules[key];
    return new vm.SyntheticModule(Object.keys(items),function(){for(const [k,v] of Object.entries(items))this.setExport(k,v);},{context});
  });
  await route.evaluate();
  const response=await route.namespace.POST({url:'https://studio.test/api/customer/access',formData:async()=>new Map([['email','test@example.test'],['next',next]])});
  return {response,mail};
}
const signed=await login('/account/book');
assert.equal(signed.mail.url.searchParams.get('next'),'/account/book');
assert.equal(signed.mail.url.pathname,'/account/access');
assert.equal(signed.response.status,303);
assert.equal(signed.response.url.searchParams.get('next'),'/account/book');
assert.equal(signed.response.url.searchParams.has('token'),false);
assert.equal((await login('https://elsewhere.test')).mail.url.searchParams.get('next'),null);
assert.equal((await login('book')).mail.url.searchParams.get('next'),'/account/book');
const unknown=await login('/account/book',false);
assert.equal(unknown.mail,undefined);
assert.equal(unknown.response.url.href,signed.response.url.href);
const limited=await login('/account/book',true,true);
assert.equal(limited.mail,undefined);
assert.equal(limited.response.url.searchParams.get('busy'),'1');
console.log('Hour pack history, refund and expiry, checkout verification and sign-in routing passed.');
