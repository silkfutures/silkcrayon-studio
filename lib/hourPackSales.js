// Paid prepaid-hour purchases are independent of dated sessions and checkout attempts.
export function hourPackFulfilment(payment, ledgerRows, pass, now=Date.now()){
 const hours=Number(payment.hours_credit||0);
 const credited=ledgerRows.filter(x=>x.payment_id===payment.id&&Number(x.hours_delta)>0).reduce((sum,x)=>sum+Number(x.hours_delta),0);
 if(Number(payment.refunded_amount_pence)>0)return {label:Number(payment.refunded_amount_pence)>=Number(payment.amount_pence)?'Refunded':'Part refunded',warning:true,remaining:null,credited};
 if(credited!==hours)return {label:'Credit needs checking',warning:true,remaining:null,credited};
 if(!pass){
  if(/30.day studio pass/i.test(payment.description||''))return {label:'Pass record needs checking',warning:true,remaining:null,credited};
  return {label:'Credited to shared balance',warning:false,remaining:null,credited};
 }
 if(Number(pass.hours_purchased)!==hours||!Number.isFinite(Date.parse(pass.expires_at))||!(Number(pass.hours_spent)>=0&&Number(pass.hours_spent)<=hours))return {label:'Pass record needs checking',warning:true,remaining:null,credited};
 const expired=Boolean(pass.expired_at)||Date.parse(pass.expires_at)<=now;
 const remaining=expired?0:Math.max(0,Number(pass.hours_purchased)-Number(pass.hours_spent||0));
 return {label:expired?'Expired':remaining===0?'Used in full':'Ready to book',warning:false,remaining,credited};
}

export async function loadHourPackSales(db,{page=1,size=20,customerId}={}){
 const offset=(page-1)*size;
 let query=db.from('studio_payments')
  .select('id,customer_id,description,amount_pence,refunded_amount_pence,hours_credit,paid_at,created_at,kind,status,customers(full_name,artist_name,email)',{count:'exact'})
  .eq('status','paid').gt('hours_credit',0).is('voided_at',null);
 if(customerId)query=query.eq('customer_id',customerId);
 const {data:payments,error,count}=await query.order('paid_at',{ascending:false,nullsFirst:false}).order('created_at',{ascending:false}).order('id').range(offset,offset+size-1);
 if(error)throw error;
 if(!payments?.length)return {sales:[],count:count||0};
 const ids=payments.map(x=>x.id);
 const [ledger,passes]=await Promise.all([
  db.from('credit_ledger').select('payment_id,hours_delta').in('payment_id',ids),
  db.from('studio_pass_purchases').select('payment_id,hours_purchased,hours_spent,expires_at,expired_at').in('payment_id',ids)
 ]);
 if(ledger.error||passes.error)throw ledger.error||passes.error;
 const now=Date.now();
 return {count:count??payments.length,sales:payments.map(payment=>{
  const pass=(passes.data||[]).find(x=>x.payment_id===payment.id);
  return {...payment,pass:pass||null,fulfilment:hourPackFulfilment(payment,ledger.data||[],pass,now)};
 })};
}
