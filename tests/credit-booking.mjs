import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import * as services from '../lib/services.js';
import * as availability from '../lib/availability.js';
import * as credit from '../lib/creditBooking.js';

const now = Date.parse('2026-12-19T10:00:00Z');
const pass = {hours_purchased:'4.00',hours_spent:'0.00',expires_at:'2027-01-18T09:00:00Z',expired_at:null};
const ledger = [{hours_delta:'4.00'}];
const active = credit.getBookingCredit(ledger,[pass],now);
assert.equal(active.balance,4);
assert.equal(credit.lastBookingDate(active,4),'2027-01-18');
assert.equal(credit.getBookingCredit(ledger,[pass],Date.parse(pass.expires_at)).balance,0);
assert.equal(credit.getBookingCredit([...ledger,{hours_delta:-4}],[{...pass,expired_at:pass.expires_at}],Date.parse(pass.expires_at)).balance,0);
const partial = credit.getBookingCredit(
  [{hours_delta:1}, ...ledger, {hours_delta:-2}],
  [{...pass,hours_spent:2,expires_at:'2027-06-14T23:00:00Z'}],now);
assert.equal(credit.lastBookingDate(partial,3),'2027-06-14'); // British Summer Time midnight
assert.equal(credit.lastBookingDate(partial,1),undefined); // unexpiring credit
assert.equal(credit.futureStudioSlot('2026-12-19','10:05',now),false);
assert.equal(credit.futureStudioSlot('2026-12-19','10:30',now),true);

const session = {service:'vocal-recording',duration:240,date:'2027-01-10',start:'10:00',end:'14:00'};
async function simulate({signedIn=true,body={},reservedError,bookings=[]}={}) {
  const calls=[], deferred=[];
  const db={
    from(table) {
      const rows = {credit_ledger:ledger, bookings, blockouts:[]}[table];
      assert.ok(rows,table);
      return {select(){return this},gte(){return this},lte(){return this},in(){return this},eq(){return this},data:rows};
    },
    async rpc(name,args){
      assert.equal(name,'reserve_credit_booking');
      calls.push(args);
      return reservedError ? {error:{message:reservedError}} : {data:'booking-id'};
    }
  };
  const noop = ()=>{};
  const modules = {
    'next/server':{NextResponse:{json:(data,opts)=>({data,status:opts?.status || 200})},after:fn=>deferred.push(fn)},
    '../../../../lib/supabase':{getAdminDb:()=>db},
    '../../../../lib/customerAuth':{getCustomerContext:async()=>signedIn ? {customer:{id:'account'}} : null},
    '../../../../lib/services':services,
    '../../../../lib/availability':availability,
    '../../../../lib/creditBooking':{futureStudioSlot:(date,start)=>credit.futureStudioSlot(date,start,now)},
    '../../../../lib/callPrep':{ensureCallPrep:noop},
    '../../../../lib/notifications':{confirmationEmail:noop,newBookingOwnerEmail:noop,ownerEmails:noop,sendLoggedNotification:noop,sendStaffLoggedNotification:noop}
  };
  const context=vm.createContext({console});
  const src=readFileSync(new URL('../app/api/customer/credits-booking/route.js',import.meta.url),'utf8');
  const route=new vm.SourceTextModule(src,{context});
  await route.link(name=>{
    const exports=modules[name];
    assert.ok(exports,name);
    return new vm.SyntheticModule(Object.keys(exports),function(){
      for(const [key,value] of Object.entries(exports))this.setExport(key,value);
    },{context});
  });
  await route.evaluate();
  const result=await route.namespace.POST({json:async()=>({...session,...body})});
  return {...result,calls,deferred};
}
const success=await simulate({body:{customer_id:'untrusted',amount_pence:1}});
assert.equal(success.status,200);
assert.equal(success.data.bookingId,'booking-id');
assert.equal(success.calls.length,1);
assert.equal(success.calls[0].p_customer_id,'account');
assert.equal(success.calls[0].p_duration_minutes,240);
assert.equal(success.calls[0].p_booking_date,'2027-01-10');
assert.ok(success.deferred.length > 0);
for(const [args,status] of [
  [{signedIn:false},401],
  [{body:{date:'2026-12-18'}},400],
  [{body:{date:'2027-02-30'}},400],
  [{body:{duration:300,end:'15:00'}},409],
  [{body:{end:'15:00'}},409],
  [{bookings:[{booking_date:session.date,start_time:'12:00',end_time:'13:00',status:'confirmed'}]},409]
]){
  const failure=await simulate(args);
  assert.equal(failure.status,status);
  assert.equal(failure.calls.length,0);
}
const expired=await simulate({reservedError:'insufficient_credits'});
assert.equal(expired.status,409);
assert.match(expired.data.error,/expiry/);
assert.equal(expired.deferred.length,0);
console.log('Studio credit date and booking tests passed');
