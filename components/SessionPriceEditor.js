'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { formatGBP } from '../lib/services';
import { defaultAdjustmentNotification, priceInPence, sessionPrice } from '../lib/sessionPrice';

export default function SessionPriceEditor({booking, history = []}) {
 const router = useRouter();
 const initial = sessionPrice(booking);
 const [open, setOpen] = useState(false);
 const [amount, setAmount] = useState((initial.agreed / 100).toFixed(2));
 const [reason, setReason] = useState('');
 const [notify, setNotify] = useState(defaultAdjustmentNotification(booking));
 const [busy, setBusy] = useState(false);
 const [message, setMessage] = useState('');
 const draft = priceInPence(amount);
 const preview = open && draft !== null ? sessionPrice({...booking, amount_pence: draft, original_amount_pence: initial.original}) : initial;

 async function save(event) {
  event.preventDefault();
  setBusy(true);
  setMessage('');
  try {
   const response = await fetch(`/api/admin/bookings/${booking.id}/price`, {
    method: 'PATCH', headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({amount, reason, notify, expectedUpdatedAt: booking.updated_at}),
   });
   const result = await response.json();
   if (!response.ok) {
    setMessage(result.error || 'Could not save the price.');
    if (response.status === 409) router.refresh();
    return;
   }
   setMessage(['Session price saved.', result.notified ? 'Customer email sent.' : '', ...result.warnings].filter(Boolean).join(' '));
   setOpen(false);
   setReason('');
   router.refresh();
  } catch {
   setMessage('Could not confirm the save. Refresh the session to check its current price.');
  } finally {
   setBusy(false);
  }
 }

 return <div data-sensitive="financial">
  <dl className="sessionBriefGrid">
   <div><dt>Original price</dt><dd>{formatGBP(initial.original)}</dd></div>
   <div><dt>{open ? 'Revised price' : 'Agreed price'}</dt><dd>{formatGBP(preview.agreed)}</dd></div>
   <div><dt>Amount paid</dt><dd>{formatGBP(initial.gross)}</dd></div>
   {initial.refunded > 0 && <div><dt>Refunded</dt><dd>{formatGBP(initial.refunded)}</dd></div>}
   <div><dt>Outstanding balance</dt><dd>{formatGBP(preview.due)}</dd></div>
   {preview.overpaid > 0 && <div><dt>Overpayment</dt><dd>{formatGBP(preview.overpaid)}</dd></div>}
  </dl>
  {!open && <button type="button" className="engSecondaryAction" onClick={() => {
   setAmount((initial.agreed / 100).toFixed(2));
   setNotify(defaultAdjustmentNotification(booking));
   setMessage('');
   setOpen(true);
  }}>Edit Session Price</button>}
  {open && <form onSubmit={save} className="formGrid">
   <label className="field">Revised price (£)<input type="number" inputMode="decimal" min="0" max="999999.99" step="0.01" required value={amount} onChange={event => setAmount(event.target.value)} disabled={busy}/></label>
   <label className="field">Reason (optional)<textarea rows="2" maxLength="500" value={reason} onChange={event => setReason(event.target.value)} disabled={busy}/></label>
   <label className="check"><input type="checkbox" checked={notify} onChange={event => setNotify(event.target.checked)} disabled={busy}/> Email the customer about the adjustment</label>
   <div>
    <button className="engPrimaryAction buttonLike" disabled={busy || draft === null || draft === initial.agreed}>{busy ? 'Saving…' : 'Save price'}</button>
    <button type="button" className="engSecondaryAction" disabled={busy} onClick={() => setOpen(false)}>Cancel</button>
   </div>
  </form>}
  {message && <p role="status">{message}</p>}
  {initial.due > 0 && booking.balance_payment_url && <p><a className="textLink" href={booking.balance_payment_url}>Open balance payment link ↗</a></p>}
  {history.length > 0 && <details><summary>Price history</summary><ul>{history.map(event => <li key={event.id}>
   {new Intl.DateTimeFormat('en-GB',{dateStyle:'medium',timeStyle:'short',timeZone:'Europe/London'}).format(new Date(event.created_at))}
   {' · '}{event.actor_name || 'Staff'}{' · '}{formatGBP(event.snapshot.previous_amount_pence)} → {formatGBP(event.snapshot.revised_amount_pence)}
   {event.note && <> · {event.note}</>}
  </li>)}</ul></details>}
 </div>;
}
