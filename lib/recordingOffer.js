// Shared by the public booking UI and server checkout. Keep other services untouched.
export const RECORDING_OFFER_END = "2026-12-01T00:00:00Z";
export const RECORDING_OFFER_HOURLY_PENCE = 4000;
export function recordingOfferActive(now = Date.now()) {
  return now < Date.parse(RECORDING_OFFER_END);
}
export function recordingOfferEligible(slug, duration, now = Date.now()) {
  return slug === "vocal-recording" && Number(duration) >= 120 && recordingOfferActive(now);
}
export function recordingOfferPrice(duration) {
  return Math.round(Number(duration) / 60 * RECORDING_OFFER_HOURLY_PENCE);
}

// London is on GMT at the December cutoff.
export const STANDARD_STUDIO_HOURLY_PENCE = 5000;
export const RECORDING_OFFER_END_MS = Date.parse(RECORDING_OFFER_END);
export const PRICING_TRANSITION_MESSAGE = 'Discounted checkout is closing for the midnight price change. Existing checkouts can still be completed before midnight. Please try again from midnight UK time.';

export function standardStudioHourlyPence(configured = STANDARD_STUDIO_HOURLY_PENCE, now = Date.now()) {
  return recordingOfferActive(now) ? configured : STANDARD_STUDIO_HOURLY_PENCE;
}
export function recordingPrice(duration, configured, now = Date.now()) {
  return recordingOfferEligible('vocal-recording', duration, now)
    ? recordingOfferPrice(duration)
    : Math.round(Number(duration) / 60 * standardStudioHourlyPence(configured, now));
}

// Stripe requires a minimum checkout lifetime of 30 minutes. Allow a minute
// for request latency and never create a discounted checkout that outlives midnight.
export function discountedCheckoutClosing(now = Date.now()) {
  return now >= RECORDING_OFFER_END_MS - 31 * 60_000;
}
