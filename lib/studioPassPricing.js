import {STANDARD_STUDIO_HOURLY_PENCE} from './recordingOffer.js';

// Prepaid passes reward larger commitments; rates are independent of seasonal offers.
export const STUDIO_PASS_TIERS = Object.freeze({4:4500,5:4250,6:4000,7:3750,8:3500});
export const STUDIO_PASS_HOURS = Object.freeze(Object.keys(STUDIO_PASS_TIERS).map(Number));
export function studioPassHourlyPence(hours) {
 const h=Number(hours);
 if (!STUDIO_PASS_HOURS.includes(h)) throw new Error('Choose between 4 and 8 pass hours.');
 return STUDIO_PASS_TIERS[h];
}
export function studioPassPrice(hours) {
 return Number(hours)*studioPassHourlyPence(hours);
}
export function studioPassComparisonPrice(hours) {
 return Number(hours)*STANDARD_STUDIO_HOURLY_PENCE;
}
