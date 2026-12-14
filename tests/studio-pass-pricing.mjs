import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import * as passPricing from '../lib/studioPassPricing.js';
import {createWebsiteCheckout} from '../lib/onsiteCheckout.js';
const now=Date.parse('2026-12-14T12:00:00Z');
import * as offer from '../lib/recordingOffer.js';
const cutoff=offer.RECORDING_OFFER_END_MS;
const pricing=passPricing;
const rates={4:4500,5:4250,6:4000,7:3750,8:3500};
const totals={4:18000,5:21250,6:24000,7:26250,8:28000};
assert.deepEqual(passPricing.STUDIO_PASS_HOURS,[4,5,6,7,8]);
for(const h of [4,5,6,7,8]){
 assert.equal(passPricing.studioPassHourlyPence(h),rates[h]);
 assert.equal(passPricing.studioPassPrice(h),totals[h]);
 assert.equal(pricing.studioPassComparisonPrice(h),h*5000);
 if(h>4){assert(rates[h]<rates[h-1]);assert(totals[h]>totals[h-1]);}
}
for(const h of [0,3,9,4.5,'bad'])assert.throws(()=>passPricing.studioPassPrice(h));
async function checkout(path,body, at=now){
 const calls={};
 const customer={id:'customer',email:'test@example.com',full_name:'Test'};
 const db={from(table){
  const q={select(){return q},eq(){return q},limit(){return q},update(){return q},
   insert(row){calls.payment=row;return q},
   maybeSingle:async()=>({data:customer}),
   single:async()=>({data:{id:'payment'},error:null}),
   then(resolve,reject){return Promise.resolve({data:[],error:null}).then(resolve,reject)}
  };return q;
 }};
 const stripe={checkout:{sessions:{create:async params=>{calls.stripe=params;return{id:'cs_test',url:'https://checkout.example.test',client_secret:'test_secret'}}}},
  paymentMethodDomains:{list:async()=>({data:[{id:'pmd_test',enabled:true,apple_pay:{status:'active'}}]})}};
 const modules={
 '../../../../lib/studioPassPricing':pricing,
 '../../../../lib/recordingOffer':offer,
 '../../../../lib/onsiteCheckout':{createWebsiteCheckout},
 '../../../../lib/publicFormGuard':{publicFormGuard:async()=>null},
 'next/server':{NextResponse:{json:(data,options={})=>({data,status:options.status||200})}},
 '../../../../lib/supabase':{getAdminDb:()=>db},
 '../../../../lib/stripe':{getStripe:()=>stripe},
 '../../../../lib/rateLimit':{rateLimit:async()=>true},
 '../../../../lib/promotions':{getPromotionFor:async()=>null},
 '../../../../lib/studioSettings':{getStudioSettings:async()=>({studioHourlyPricePence:5000})},
 '../../../../lib/customerAuth':{getCustomerContext:async()=>({customer})}
 };
 const clock=class extends Date { static now(){return at;} };
 const context=vm.createContext({console,Date:clock,process,URL});
 const mod=new vm.SourceTextModule(readFileSync(new URL(path,import.meta.url),'utf8'),{context});
 await mod.link(name=>{assert.ok(modules[name],name);const exports=modules[name];return new vm.SyntheticModule(Object.keys(exports),function(){for(const[k,v]of Object.entries(exports))this.setExport(k,v)},{context})});await mod.evaluate();
 const req={url:'https://silkcrayon.com/api/store/checkout',headers:new Headers({origin:'https://silkcrayon.com'}),json:async()=>({...body}),clone(){return this}};
 return {response:await mod.namespace.POST(req),calls};
}
const old=process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY;
try{
 process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY='pk_test_example';
 for(const checkoutMode of ['hosted','onsite'])for(const hours of [4,5,6,7,8]){
  const {response,calls}=await checkout('../app/api/store/checkout/route.js',{kind:'studio_pass',hours,checkoutMode,buyerName:'Test',buyerEmail:'test@example.com',amount:1});
  assert.equal(response.status,200,JSON.stringify(response));
  assert.equal(calls.stripe.line_items[0].price_data.unit_amount,totals[hours]);
  assert.equal(calls.payment.amount_pence,totals[hours]);
  assert.equal(calls.payment.list_amount_pence,hours*5000);
  assert.equal(calls.payment.discount_amount_pence,hours*5000-totals[hours]);
  assert.equal(calls.stripe.metadata.hours_credit,String(hours));
  if(checkoutMode==='onsite'){assert.equal(response.data.walletsReady,true);assert.deepEqual(calls.stripe.payment_method_types,['card']);}
 }
 for(const hours of [4,5,6,7,8]){
  const {response,calls}=await checkout('../app/api/customer/packages/route.js',{hours,amount:1});
  assert.equal(response.status,200);
  assert.equal(calls.stripe.line_items[0].price_data.unit_amount,totals[hours]);
  assert.equal(calls.payment.amount_pence,totals[hours]);
  assert.equal(calls.payment.list_amount_pence,hours*5000);
  assert.equal(calls.payment.discount_amount_pence,hours*5000-totals[hours]);
 }
 for(const kind of ['gift','hours']){
  const {response,calls}=await checkout('../app/api/store/checkout/route.js',{kind,hours:4,buyerName:'Test',buyerEmail:'test@example.com',recipientName:'Recipient',recipientEmail:'recipient@example.com',giftDelivery:'buyer'});
  assert.equal(response.status,200);assert.equal(calls.stripe.line_items[0].price_data.unit_amount,20000);
  if(kind==='gift'){assert.equal(calls.stripe.metadata.gift_delivery,'buyer');assert.equal(calls.stripe.metadata.recipient_email,'recipient@example.com');assert.equal(calls.stripe.customer_email,'test@example.com');assert.equal(calls.payment.kind,'gift');}
 }
 const invalidPortal=await checkout('../app/api/customer/packages/route.js',{hours:4.5});
 assert.equal(invalidPortal.response.status,400);
 const invalid=await checkout('../app/api/store/checkout/route.js',{kind:'studio_pass',hours:3});
 assert.equal(invalid.response.status,400);assert.equal(invalid.calls.stripe,undefined);
 for(const route of ['../app/api/store/checkout/route.js','../app/api/customer/packages/route.js']){
  const data={kind:'studio_pass',hours:8,buyerName:'Test',buyerEmail:'test@example.com',amount:1};
  const closing=await checkout(route,data,cutoff-1);
  assert.equal(closing.response.status,200);
  assert.equal(closing.calls.stripe.line_items[0].price_data.unit_amount,28000);
  const after=await checkout(route,data,cutoff);
  assert.equal(after.response.status,200);
  assert.equal(after.calls.stripe.line_items[0].price_data.unit_amount,28000);
  assert.equal(after.calls.payment.list_amount_pence,40000);
  assert.equal(after.calls.payment.discount_amount_pence,12000);
  const earlier=await checkout(route,data,cutoff-32*60_000);
  assert.equal(earlier.response.status,200);
  assert.equal(earlier.calls.stripe.expires_at,undefined);
 }
 const giftMissingRecipient=await checkout('../app/api/store/checkout/route.js',{kind:'gift',hours:2,buyerName:'Test',buyerEmail:'test@example.com'});
 assert.equal(giftMissingRecipient.response.status,400);
 console.log('Pass prices: every tier, hosted/card/wallet checkout, all portal tiers, exact savings, invalid hours and unchanged gift/pack prices passed.');
}finally{if(old===undefined)delete process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY;else process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY=old;}
