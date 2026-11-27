import { recordingOfferActive, RECORDING_OFFER_HOURLY_PENCE, STANDARD_STUDIO_HOURLY_PENCE } from './recordingOffer.js';

export function studioPassHourlyPence(now = Date.now()) {
 return recordingOfferActive(now) ? 3500 : STANDARD_STUDIO_HOURLY_PENCE;
}
export function studioPassPrice(hours, now = Date.now()) {
 if (!Number.isInteger(Number(hours)) || Number(hours) < 4 || Number(hours) > 8) throw new Error('Choose between 4 and 8 pass hours.');
 return Number(hours) * studioPassHourlyPence(now);
}
export function studioPassComparisonPrice(hours, now = Date.now()) {
 return Number(hours) * (recordingOfferActive(now) ? RECORDING_OFFER_HOURLY_PENCE : STANDARD_STUDIO_HOURLY_PENCE);
}
