import {needsSessionReport} from './unresolvedSessions.js';
import {sessionStartUtc,sessionEndUtc} from './engineerWorkRules.js';

export const reportProjectOptions=[
 ['', 'Not recorded'],
 ['in_progress','In progress'],
 ['needs_recording','Needs another recording session'],
 ['ready_for_mix','Ready for Studio Finish'],
 ['waiting_artist','Waiting on artist'],
 ['complete','Complete'],
];

export function batchReportSnapshot(booking){
 return {
  bookingId:booking.id,
  expectedEngineerUserId:booking.engineer_user_id||null,
  expectedDate:booking.booking_date,
  expectedStartTime:String(booking.start_time||'').slice(0,5),
  expectedDurationMinutes:Number(booking.duration_minutes),
 };
}

function fail(error,status=400){return {error,status};}

// Only routine, explicitly verified, past bookings can use the bulk workflow.
// Build the same input as the standard report from current database values, not client-supplied fees or artist details.
export function prepareBatchReport({booking,input,ctx,dismissed=false,today,now=Date.now()}){
 if(!['owner','engineer'].includes(ctx?.profile?.role))return fail('Staff access required.',403);
 if(!booking)return fail('Session not found.',404);
 const owner=ctx.profile.role==='owner',assigned=booking.engineer_user_id||null;
 if(!owner&&assigned!==ctx.user.id)return fail('This booking is not assigned to you.',403);
 if(input.confirmRoutine!==true)return fail('Confirm that the session took place without issues.');
 const start=sessionStartUtc(booking),duration=Number(booking.duration_minutes);
 const end=sessionEndUtc(booking)|| (start&&Number.isFinite(duration)&&duration>0?new Date(start.getTime()+duration*60000):null);
 if(dismissed||!needsSessionReport(booking,today,now)||!end||!Number.isFinite(end.getTime())||end.getTime()>now)return fail('This session is no longer eligible for bulk completion. Refresh the list.',409);
 const snapshot=batchReportSnapshot(booking);
 if(Object.entries(snapshot).some(([key,value])=>input[key]!==value))return fail('The booking has changed since you selected it. Refresh and review it again.',409);
 const engineerUserId=owner?input.engineerUserId:ctx.user.id;
 if(typeof engineerUserId!=='string'||!engineerUserId)return fail('Choose the engineer for this session.');
 if(assigned&&assigned!==engineerUserId)return fail('Use the individual report to change the assigned engineer.',409);
 const actualHours=Number(input.actualHours);
 if(!Number.isFinite(actualHours)||actualHours<0.25||actualHours>24)return fail('Enter valid hours worked (0.25–24).');
 const artistName=booking.customers?.artist_name||booking.customers?.full_name;
 if(!artistName)return fail('This booking is missing an artist. Open the individual report.');
 const projectStatus=input.projectStatus||'';
 if(!reportProjectOptions.some(([value])=>value===projectStatus))return fail('Choose a valid project status.');
 const paymentMethod=booking.payment_method==='stripe'?'Stripe':booking.payment_method||null;
 return {body:{
  bookingId:booking.id,engineerUserId,artistName,sessionDate:booking.booking_date,startTime:snapshot.expectedStartTime,
  actualHours,studioFee:Number(booking.amount_pence||0)/100,paymentMethod,
  workCompleted:typeof input.workCompleted==='string'?input.workCompleted.trim().slice(0,4000):'',
  projectStatus,issuesFlagged:'no',
  sendFollowup:input.sendFollowup===true,
 }};
}
