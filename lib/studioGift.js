// Gift cards are email vouchers tied to the recipient's account, not bearer codes.
const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));

export function giftEmails({session,customer,hours,base}) {
 const metadata=session.metadata||{};
 const buyerName=String(metadata.buyer_name||'Someone').trim();
 const recipientName=String(metadata.recipient_name||customer.full_name||'the recipient').trim();
 const buyerEmail=String(session.customer_email||session.customer_details?.email||'').trim().toLowerCase();
 const recipientEmail=String(customer.email||'').trim().toLowerCase();
 const sendToBuyer=metadata.gift_delivery==='buyer'&&Boolean(buyerEmail);
 const quantity=`${hours} studio hour${hours===1?'':'s'}`;
 const card=`<div style="font-family:Arial,sans-serif;background:#0d0a11;color:#fff;padding:24px;border-radius:14px;max-width:600px;margin:auto"><div style="border:1px solid #8063a0;padding:26px;border-radius:10px"><div style="color:#d3adff;letter-spacing:3px;font-size:12px">SILKCRAYON STUDIOS · CARDIFF BAY</div><h1 style="font-size:28px;margin:24px 0 6px">The gift of studio time.</h1><div style="font-size:28px;color:#d3adff;font-weight:bold;margin:14px 0">${quantity}</div><p>For <b>${escapeHtml(recipientName)}</b> · from ${escapeHtml(buyerName)}</p>${metadata.gift_message?`<p style="border-left:2px solid #c394ff;padding:10px 14px;white-space:pre-wrap">${escapeHtml(metadata.gift_message)}</p>`:''}<p style="line-height:1.6;color:#ddd">Recording studio time with an engineer included. Your hours are credited to <b>${escapeHtml(recipientEmail)}</b>. Sign in to My Studio using this email address and choose a session when you're ready.</p><p><a href="${escapeHtml(base)}/account/login" style="display:inline-block;background:#c394ff;color:#09050d;padding:12px 18px;text-decoration:none;font-weight:bold;border-radius:6px">Open My Studio →</a></p></div></div>`;
 if(sendToBuyer) return [{to:buyerEmail,subject:`Your Silkcrayon gift card for ${recipientName} is ready`,html:`<p style="font-family:Arial">Your payment is confirmed. Forward or print the gift card below when you're ready to give it. We have not emailed the recipient.</p>${card}`}];
 const messages=[{to:recipientEmail,subject:`You’ve been gifted ${quantity} at Silkcrayon`,html:card}];
 if(buyerEmail&&buyerEmail!==recipientEmail) messages.push({to:buyerEmail,subject:`Your Silkcrayon gift for ${recipientName} is confirmed`,html:`<p style="font-family:Arial">Payment is confirmed. We have emailed the recipient their gift card. Your gift includes ${quantity}; they can choose the date later.</p>`});
 return messages;
}

// A query parameter is not proof of payment. Confirm the session and purchase kind with Stripe.
export async function paidStudioStoreCheckout(stripe,sessionId,kind){
 if(typeof sessionId!=='string'||!/^cs_(?:test|live)_[A-Za-z0-9]+$/.test(sessionId)||sessionId.length>250)return null;
 try{
  const session=await stripe.checkout.sessions.retrieve(sessionId);
  const hours=Number(session.metadata?.hours_credit);
  if(session.payment_status!=='paid'||session.status!=='complete'||session.metadata?.payment_kind!==kind||!session.metadata?.studio_payment_id||!Number.isInteger(hours)||hours<(kind==='studio_pass'?4:kind==='hours'?3:1)||hours>(kind==='hours'?10:8))return null;
  return {hours,delivery:session.metadata?.gift_delivery==='buyer'?'buyer':'recipient'};
 }catch{return null;}
}
