const pence = value => Math.max(0, Number(value) || 0);
const settled = new Set(['paid', 'part_refunded', 'refunded']);

export function sessionPrice(booking) {
 const agreed = pence(booking.amount_pence);
 const original = pence(booking.original_amount_pence ?? agreed);
 const covered = booking.payment_method === 'credits' || Boolean(booking.project_id);
 const recorded = pence(booking.amount_paid_pence);
 const legacyRefund = booking.original_amount_pence == null && booking.payment_status === 'refunded';
 const gross = covered ? 0 : legacyRefund ? Math.max(recorded, original) : recorded || (settled.has(booking.payment_status) ? original : 0);
 const refunded = Math.min(gross, pence(booking.refunded_amount_pence ?? (booking.payment_status === 'refunded' ? gross : 0)));
 const received = gross - refunded;
 const due = covered || booking.payment_status === 'refunded' || (booking.payment_status === 'part_refunded' && booking.original_amount_pence == null) ? 0 : Math.max(0, agreed - received);
 return {original, agreed, gross, refunded, received, due, overpaid: Math.max(0, received - agreed), covered};
}

export function defaultAdjustmentNotification(booking) {
 const price = sessionPrice(booking);
 return price.due > 0 && !['cancelled', 'no_show'].includes(booking.status);
}

export function priceInPence(text) {
 const value = String(text ?? '').trim();
 if (!/^\d{1,6}(\.\d{1,2})?$/.test(value)) return null;
 return Math.round(Number(value) * 100);
}
