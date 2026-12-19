import {londonDateTimeToUtc} from './time.js';

const londonDate = new Intl.DateTimeFormat('en-CA', {
  timeZone:'Europe/London',year:'numeric',month:'2-digit',day:'2-digit'
});

// Mirrors studio_pass_booking_date_check without writing expiry entries on a page view.
// Once expired_at is set, the ledger already includes the expiry debit.
export function getBookingCredit(ledger, passes, now = Date.now()) {
  let balance = ledger.reduce((total, row) => total + Number(row.hours_delta), 0);
  const expiries = [];
  for (const pass of passes) {
    const hours = Number(pass.hours_purchased) - Number(pass.hours_spent);
    if (pass.expired_at || hours <= 0) continue;
    const expires = Date.parse(pass.expires_at);
    if (expires <= now) balance -= hours;
    else {
      // The RPC compares the session's London midnight strictly before expiry.
      expiries.push({hours, expiresAt:pass.expires_at, lastDate:londonDate.format(expires - 1)});
    }
  }
  expiries.sort((a, b) => Date.parse(a.expiresAt) - Date.parse(b.expiresAt));
  return {balance:Math.round(balance * 100) / 100, expiries};
}

// A separate ordinary credit balance can still fund sessions after a pass expires.
export function lastBookingDate(credit, needed) {
  let remaining = credit.balance;
  for (const {hours, lastDate} of credit.expiries) {
    remaining -= hours;
    if (remaining < needed) return lastDate;
  }
  return undefined;
}

export function futureStudioSlot(date, start, now = Date.now()) {
  const instant = londonDateTimeToUtc(date, start);
  return Boolean(instant && instant.getTime() > now + 5 * 60_000);
}
