import { NextResponse } from 'next/server';
import { getAdminDb } from '../../../lib/supabase';
import { getStripe } from '../../../lib/stripe';
import { sessionPrice } from '../../../lib/sessionPrice';
import { formatGBP } from '../../../lib/services';

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const headers = {'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer', 'X-Robots-Tag': 'noindex'};
const unavailable = 'This balance link is no longer active. Contact Silkcrayon Studios if you need help.';

function page(message, {status = 200, pay = false} = {}) {
 return new NextResponse(`<!doctype html><html lang="en"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Silkcrayon Studios · Session payment</title><style>body{font:1rem/1.5 system-ui;background:#110d17;color:#fff;margin:0;padding:clamp(1.25rem,6vw,4rem)}main{max-width:34rem;margin:auto}button{font:inherit;font-weight:bold;background:#c394ff;color:#110d17;border:0;border-radius:.4rem;padding:.75rem 1rem;cursor:pointer}</style><main><h1>Silkcrayon Studios</h1><p>${message}</p>${pay ? '<form method="post"><button>Continue to secure payment</button></form>' : ''}</main></html>`,
  {status, headers: {...headers, 'Content-Type': 'text/html; charset=utf-8'}});
}

export async function GET(_req, {params}) {
 const {revision} = await params;
 if (!uuid.test(revision)) return page(unavailable, {status: 404});
 const {data: booking,error} = await getAdminDb().from('bookings').select('*').eq('price_revision_id',revision).maybeSingle();
 if (error) return page('Could not load your balance. Please try again shortly.', {status: 503});
 if (!booking || !booking.balance_payment_url || ['cancelled','no_show'].includes(booking.status)) return page(unavailable, {status: 410});
 const {due} = sessionPrice(booking);
 if (!due) return page('There is no outstanding balance for this session.');
 return page(`Your outstanding session balance is <strong>${formatGBP(due)}</strong>.`, {pay: true});
}

export async function POST(req, {params}) {
 const {revision} = await params;
 if (!uuid.test(revision)) return page(unavailable, {status: 404});
 if (req.headers.get('sec-fetch-site') === 'cross-site') return page(unavailable, {status: 403});
 const db = getAdminDb();
 try {
  const stripe = getStripe();
  for (let attempt = 0; attempt < 2; attempt++) {
   const {data: p, error} = await db.rpc('reserve_revised_session_balance', {p_revision: revision});
   if (error) throw error;
   if (!p?.id) return page(unavailable, {status: 410});
   if (p.stripe_checkout_session_id) {
    const existing = await stripe.checkout.sessions.retrieve(p.stripe_checkout_session_id);
    if (existing.status === 'open' && existing.url) return NextResponse.redirect(existing.url, {status: 303, headers});
    if (existing.status !== 'expired') return page('Payment is being confirmed. Please check your email.');
    const {error: expiryError} = await db.from('studio_payments').update({status: 'expired'}).eq('id',p.id).eq('status','pending');
    if (expiryError) throw expiryError;
    continue;
   }

   const base = process.env.NEXT_PUBLIC_SITE_URL || 'https://silkcrayon.com';
   const checkout = await stripe.checkout.sessions.create({
    mode: 'payment', payment_method_types: ['card'], invoice_creation: {enabled: true},
    client_reference_id: p.id, metadata: {studio_payment_id: p.id, booking_id: p.booking_id, payment_kind: 'session_price_adjustment'},
    line_items: [{quantity: 1, price_data: {currency: 'gbp', unit_amount: p.amount_pence, product_data: {name: p.description}}}],
    success_url: new URL('/booking/success?session_id={CHECKOUT_SESSION_ID}', base).href,
    cancel_url: new URL(`/session-balance/${revision}`, base).href,
   }, {idempotencyKey: `session-balance-${p.id}`});
   const {data: saved, error: saveError} = await db.from('studio_payments')
    .update({stripe_checkout_session_id: checkout.id}).eq('id',p.id).eq('status','pending').select('id').maybeSingle();
   if (saveError) throw saveError;
   if (!saved) {
    if (checkout.status === 'open') await stripe.checkout.sessions.expire(checkout.id);
    return page(unavailable, {status: 410});
   }
   return NextResponse.redirect(checkout.url, {status: 303, headers});
  }
  return page('Could not open checkout. Please try again shortly.', {status: 503});
 } catch (error) {
  console.error('Revised session checkout failed', error.message);
  return page('Could not open checkout. Please try again shortly.', {status: 503});
 }
}
