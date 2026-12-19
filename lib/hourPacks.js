import {loadHourPackSales} from './hourPackSales.js';

// Only timed passes track spending per purchase. Standard packs go into one
// shared balance, available on the client profile.
export function describePack(payment){
  const {pass,fulfilment,customers:customer}=payment;
  const hours=Number(payment.hours_credit),amount=Number(payment.amount_pence);
  const refund=Number(payment.refunded_amount_pence||0);
  if(payment.status!=='paid'||payment.voided_at||!(hours>0))return null;
  let state;
  if(refund>=amount)state='Refunded';
  else if(refund>0)state='Part refunded';
  else if(fulfilment.warning||!customer)state='Check credit';
  else if(!pass)state='Credited';
  else if(Number(pass.hours_spent)===hours)state='Used up';
  else if(!fulfilment.remaining)state='Expired';
  else state=Number(pass.hours_spent)>0?'Part used':'Unused';
  return {
    id:payment.id, customerId:payment.customer_id, name:customer?.full_name || 'Customer unavailable',
    artist:customer?.artist_name || '', email:customer?.email || '', hours, amount, refund, state,
    spent:pass?Number(pass.hours_spent):null, expiresAt:pass?.expires_at||null,
    remaining:state==='Check credit'?null:fulfilment.remaining,
    date:payment.paid_at||payment.created_at, estimated:!payment.paid_at,
    type:pass?'Studio Pass':payment.kind==='gift'?'Gift':'Hour pack'
  };
}

export async function loadHourPacks(db,{customerId,limit}={}) {
  const packs=[];
  const size=limit || 200;
  for(let page=1;;page++){
    const {sales,count}=await loadHourPackSales(db,{customerId,page,size});
    for(const sale of sales){
      const pack=describePack(sale);
      if(pack)packs.push(pack);
    }
    if(limit || sales.length<size || page*size>=count)return packs;
  }
}
