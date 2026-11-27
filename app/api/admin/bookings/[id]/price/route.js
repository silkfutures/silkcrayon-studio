import { expireSessionCheckout } from '../../../../../../lib/sessionCheckout';
import { randomUUID } from 'node:crypto';
import { NextResponse } from 'next/server';
import { getStaffContext } from '../../../../../../lib/auth';
import { getAdminDb } from '../../../../../../lib/supabase';
import { getStripe } from '../../../../../../lib/stripe';
import { sendLoggedNotification } from '../../../../../../lib/notifications';
import { formatGBP } from '../../../../../../lib/services';
import { formatUkDate } from '../../../../../../lib/dates';
import { defaultAdjustmentNotification, priceInPence, sessionPrice } from '../../../../../../lib/sessionPrice';

const respond = (value, status = 200) => NextResponse.json(value, {status, headers: {'Cache-Control': 'no-store'}});

export async function PATCH(req, {params}) {
 try {
  if (req.headers.get('sec-fetch-site') === 'cross-site') return respond({error: 'Invalid origin.'}, 403);
  const ctx = await getStaffContext();
  if (ctx?.profile.role !== 'owner') return respond({error: 'Owner access required.'}, 403);
  const {id} = await params;
  if (!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)) return respond({error: 'Session not found.'}, 404);
  const body = await req.json().catch(() => ({}));
  const revised = priceInPence(body.amount);
  const reason = typeof body.reason === 'string' ? body.reason.trim() : '';
  if (revised === null || reason.length > 500 || typeof body.expectedUpdatedAt !== 'string') {
   return respond({error: 'Enter a valid price and a reason of up to 500 characters.'}, 400);
  }

  const db = getAdminDb();
  const {data: booking, error} = await db.from('bookings').select('*,customers(id,email)').eq('id',id).maybeSingle();
  if (error) throw error;
  if (!booking) return respond({error: 'Session not found.'}, 404);
  if (booking.updated_at !== body.expectedUpdatedAt) return respond({error: 'This session has changed. Refresh and try again.'}, 409);
  if (booking.amount_pence === revised) return respond({error: 'Enter a different agreed price.'}, 400);
  if (booking.status === 'pending' && !booking.price_revision_id && !booking.stripe_checkout_session_id && new Date(booking.hold_expires_at).getTime() > Date.now()) {
   return respond({error: 'Checkout is being prepared. Try again shortly.'}, 409);
  }

  const {data: pending, error: paymentError} = await db.from('studio_payments').select('id,payment_category,stripe_checkout_session_id')
   .eq('booking_id', id).eq('kind', 'session').eq('status', 'pending');
  if (paymentError) throw paymentError;
  const checkouts = pending.filter(p => !['extra_time','deposit'].includes(p.payment_category));
  if (checkouts.some(p => !p.stripe_checkout_session_id)) {
   return respond({error: 'A payment link is being prepared. Try again shortly.'}, 409);
  }
  const ids = new Set(checkouts.map(p => p.stripe_checkout_session_id));
  if (!booking.price_revision_id && booking.payment_status === 'unpaid' && booking.stripe_checkout_session_id) ids.add(booking.stripe_checkout_session_id);
  if (ids.size) {
   const stripe = getStripe();
   for (const checkout of ids) {
    if (!await expireSessionCheckout(stripe, checkout)) return respond({error: 'A Stripe payment is being reconciled. Refresh the session before editing.'}, 409);
   }
  }

  let openInvoice = false;
  if (booking.invoice_id) {
   const {data: invoice, error: invoiceError} = await db.from('invoices').select('status').eq('id', booking.invoice_id).maybeSingle();
   if (invoiceError) throw invoiceError;
   openInvoice = ['draft','sent'].includes(invoice?.status);
  }
  const existing = sessionPrice(booking);
  const price = sessionPrice({...booking, amount_pence: revised, amount_paid_pence: existing.gross, original_amount_pence: existing.original});
  const cancelled = ['cancelled','no_show'].includes(booking.status);
  const revision = randomUUID();
  const base = process.env.NEXT_PUBLIC_SITE_URL || 'https://silkcrayon.com';
  const url = price.due >= 30 && !cancelled && !openInvoice ? new URL(`/session-balance/${revision}`,base).href : null;
  const notify = typeof body.notify === 'boolean' ? body.notify : defaultAdjustmentNotification(booking);
  const {data: saved, error: saveError} = await db.rpc('adjust_session_price', {
   p_booking_id: id, p_actor: ctx.user.id, p_expected_updated_at: booking.updated_at, p_price: revised,
   p_reason: reason, p_revision: revision, p_balance_url: url, p_expired_payments: checkouts.map(p=>p.id), p_notify: notify,
  });
  if (saveError?.code === '40001') return respond({error: 'A payment or session update happened during this edit. Refresh and try again.'}, 409);
  if (saveError) throw saveError;

  const warnings = [];
  if (openInvoice) warnings.push('Review the linked invoice separately before collecting the revised balance.');
  if (booking.balance_payment_url && !booking.price_revision_id && booking.balance_payment_provider !== 'stripe') warnings.push('The old external link was removed from Studio OS. Revoke it in its payment provider if it has already been shared.');
  if (price.due > 0 && price.due < 30 && !cancelled) warnings.push('This balance is below Stripe’s £0.30 minimum. Arrange payment separately.');
  let notified = false;
  if (notify && booking.customers?.email) {
   const amount = formatGBP(price.agreed), balance = formatGBP(price.due);
   const details = url ? `<p><a href="${url}">Pay the revised balance of ${balance}</a></p>`
    : price.due && !cancelled ? '<p>Contact the studio to arrange payment.</p>' : '';
   const result = await sendLoggedNotification({
    booking: saved, customer: booking.customers, type: `session_price_adjusted_${revision}`,
    subject: 'Your Silkcrayon session price has been updated',
    html: `<h1>Updated session price</h1><p>Your agreed price for your ${formatUkDate(saved.booking_date)} session is now <b>${amount}</b>.</p><p>Payments received: ${formatGBP(price.received)}. Outstanding balance: ${balance}.${price.overpaid ? ` Overpayment recorded: ${formatGBP(price.overpaid)}.` : ''}</p>${details}`,
   });
   notified = Boolean(result?.ok);
  }
  if (notify && !notified) warnings.push('The price was saved, but the email could not be delivered.');
  return respond({price: sessionPrice(saved), url, notified, warnings});
 } catch (error) {
  console.error('Session price adjustment failed', error.message);
  return respond({error: 'Could not update the session price. Refresh the session to check its current price.'}, 500);
 }
}
