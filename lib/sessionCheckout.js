export async function expireSessionCheckout(stripe, id) {
 const session = await stripe.checkout.sessions.retrieve(id);
 if (session.status === 'expired') return true;
 if (session.status !== 'open' || session.payment_status === 'paid') return false;
 try {
  await stripe.checkout.sessions.expire(id);
  return true;
 } catch (error) {
  const latest = await stripe.checkout.sessions.retrieve(id);
  if (latest.status === 'expired') return true;
  if (latest.status === 'complete' || latest.payment_status === 'paid') return false;
  throw error;
 }
}
