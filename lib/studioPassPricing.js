import { recordingOfferActive, RECORDING_OFFER_HOURLY_PENCE, STANDARD_STUDIO_HOURLY_PENCE } from './recordingOffer.js';

export const STUDIO_PASS_HOURLY_PENCE = 3500;
// Studio passes have their own prepaid rate, independent of the expired session offer.
export function studioPassHourlyPence() {
 return STUDIO_PASS_HOURLY_PENCE;
}
export function studioPassPrice(hours, now = Date.now()) {
 if (!Number.isInteger(Number(hours)) || Number(hours) < 4 || Number(hours) > 8) throw new Error('Choose between 4 and 8 pass hours.');
 return Number(hours) * studioPassHourlyPence(now);
}
export function studioPassComparisonPrice(hours, now = Date.now()) {
 return Number(hours) * (recordingOfferActive(now) ? RECORDING_OFFER_HOURLY_PENCE : STANDARD_STUDIO_HOURLY_PENCE);
}
