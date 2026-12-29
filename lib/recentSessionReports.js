// Only owners can see completed reports across the studio.
export function loadRecentSessionReports(db,ctx){
 const owner=ctx.profile.role==='owner';
 let query=db.from('session_reports').select('id,booking_id,customer_id,artist_name,engineer,session_date,actual_hours,work_completed,customers(phone,email)').order('created_at',{ascending:false}).limit(owner?12:3);
 if(!owner)query=query.eq('submitted_by_user_id',ctx.user.id);
 return query;
}
