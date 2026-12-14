import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFile} from 'node:fs/promises';
import {batchReportSnapshot,prepareBatchReport} from '../lib/batchSessionReports.js';

const now=Date.parse('2026-12-14T12:00:00Z'),today='2026-12-14';
const booking={id:'existing',booking_date:'2026-10-22',start_time:'09:00:00',end_time:'12:00:00',duration_minutes:180,engineer_user_id:'eng',customer_id:'customer',customers:{artist_name:'Artist',full_name:'Artist name'},session_reports:[],status:'confirmed',amount_pence:15000,payment_status:'paid',payment_method:'bank_transfer'};
const owner={profile:{role:'owner',full_name:'Owner'},user:{id:'owner'}};
const engineer={profile:{role:'engineer',full_name:'Engineer'},user:{id:'eng'}};
const input={...batchReportSnapshot(booking),batchReport:true,confirmRoutine:true,engineerUserId:'eng',actualHours:'3',workCompleted:'  Vocals  ',projectStatus:'in_progress',studioFee:999,extraPaymentPaid:'yes',sessionPaymentPaid:'yes',artistName:'Fake artist'};
const prep=(patch={},opt={})=>prepareBatchReport({booking:{...booking,...patch},input,ctx:owner,today,now,...opt});
const result=prep();
assert.equal(result.body.artistName,'Artist');
assert.equal(result.body.studioFee,150);
assert.equal(result.body.paymentMethod,'bank_transfer');
assert.equal(result.body.actualHours,3);
assert.equal(result.body.workCompleted,'Vocals');
assert.equal(result.body.issuesFlagged,'no');
assert.equal(result.body.sendFollowup,false);
assert.equal(result.body.extraPaymentPaid,undefined);
assert.equal(result.body.sessionPaymentPaid,undefined);
assert.equal(prep({}, {input:{...input,sendFollowup:true}}).body.sendFollowup,true);
assert.equal(prep({}, {ctx:engineer}).body.engineerUserId,'eng');
assert.equal(prep({}, {ctx:{...engineer,user:{id:'other'}}}).status,403);
assert.equal(prep({}, {ctx:{...owner,profile:{role:'other'}}}).status,403);
for(const patch of [{status:'cancelled'},{status:'no_show'},{session_reports:[{id:'report'}]},{booking_date:'2026-12-15'},{booking_date:today,start_time:'11:00:00',end_time:'14:00:00'},{status:'pending',payment_status:'unpaid',payment_method:'stripe',stripe_checkout_session_id:'checkout',amount_paid_pence:0},{duration_minutes:240},{engineer_user_id:'other'}]){
 assert.equal(prep(patch).status,409,JSON.stringify(patch));
}
assert.equal(prep({}, {dismissed:true}).status,409);
assert.equal(prep({}, {input:{...input,confirmRoutine:false}}).status,400);
assert.equal(prep({}, {input:{...input,engineerUserId:'other'}}).status,409);
for(const actualHours of ['',0,-1,25,'not a number'])assert.equal(prep({}, {input:{...input,actualHours}}).status,400);
assert.equal(prep({}, {input:{...input,projectStatus:'bogus'}}).status,400);
assert.equal(prep({}, {input:{...input,projectStatus:''}}).body.projectStatus,'');
const unassigned={...booking,engineer_user_id:null};
assert.equal(prep({}, {booking:unassigned,input:{...input,...batchReportSnapshot(unassigned),engineerUserId:'owner'}}).body.engineerUserId,'owner');

// Exercise the actual report handler with a mocked DB and services.
const route=await readFile(new URL('../app/api/admin/sessions/route.js',import.meta.url),'utf8');
async function run({row=booking,body=input,ctx=owner,taskEvent=null,origin='https://example.com',existing=null}={}){
 const calls={reports:[],bookingUpdates:[],payouts:[],followups:[],events:[],paymentWrites:0};
 const db={from(table){
  const chain={select(){return chain},eq(){return chain},in(){return chain},order(){return chain},limit(){return chain},
   maybeSingle:async()=>({data:table==='bookings'?{...row,customers:{...row.customers,email:'artist@example.com'}}:table==='booking_events'?taskEvent:table==='staff_profiles'?{user_id:'eng',role:'engineer',active:true,full_name:'Engineer'}:table==='session_reports'?existing:null}),
   single:async()=>({data:table==='session_reports'?{id:'report'}:row}),
   insert(data){if(table==='session_reports')calls.reports.push(data);else if(table==='studio_payments')calls.paymentWrites++;return chain},
   update(data){if(table==='bookings')calls.bookingUpdates.push(data);return chain},
  };return chain;
 }};
 const POST=vm.runInNewContext(route.replace(/^import .*;\n/gm,'').replace('export async function POST','async function POST')+'\nPOST',{
  NextResponse:{json:(body,opts)=>({body,status:opts?.status||200})},after:()=>{},getAdminDb:()=>db,getStaffContext:async()=>ctx,
  prepareBatchReport,londonToday:()=>today,URL,recordBookingEvent:async data=>calls.events.push(data),
  createPayoutsForReport:async(_,data)=>{calls.payouts.push(data);return {created:1,total:6000}},
  processDuePayouts:async()=>{},getStudioSettings:async()=>({}),sessionFollowupEmail:()=>({subject:'Test'}),sendLoggedNotification:async data=>calls.followups.push(data),
  recalcProjectRecordingHours:async()=>{},autoReceipt:async()=>{},console,
 });
 const response=await POST({headers:{get:()=>origin},url:'https://example.com/api/admin/sessions',json:async()=>body});
 return {response,calls};
}
const saved=await run();
assert.equal(saved.response.status,200);
assert.equal(saved.calls.reports.length,1);
assert.equal(saved.calls.reports[0].booking_id,booking.id);
assert.equal(saved.calls.reports[0].submitted_by_user_id,'owner');
assert.equal(saved.calls.reports[0].actual_hours,3);
assert.equal(saved.calls.reports[0].artist_name,'Artist');
assert.equal(saved.calls.reports[0].studio_fee_pence,15000);
assert.equal(saved.calls.paymentWrites,0);
assert.equal(saved.calls.bookingUpdates[0].status,'completed');
assert.equal(saved.calls.payouts.length,1);
assert.equal(saved.calls.followups.length,0);
assert.equal(saved.calls.events.length,1);
assert.equal((await run({body:{...input,sendFollowup:true}})).calls.followups.length,1);
assert.equal((await run({row:{...booking,status:'completed'}})).calls.payouts.length,0,'An already completed booking does not release another payout.');
for(const options of [{origin:'https://elsewhere.example'},{taskEvent:{event_type:'report_dismissed'}},{existing:{id:'already'}},{row:{...booking,status:'cancelled'}},{ctx:{...engineer,user:{id:'other'}}}]){
 const rejected=await run(options);assert(rejected.response.status>=400);assert.equal(rejected.calls.reports.length,0);assert.equal(rejected.calls.paymentWrites,0);assert.equal(rejected.calls.payouts.length,0);
}
console.log('Bulk report validation, permissions, duplicate and stale booking checks, audit, payment preservation, payout and opt-in email tests passed.');
