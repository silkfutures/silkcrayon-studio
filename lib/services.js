import {STANDARD_STUDIO_HOURLY_PENCE} from './recordingOffer.js';
export const SERVICES = {
  "vocal-recording": { slug:"vocal-recording", name:"Studio Recording", short:"Recording for solo artists, bands and instrumentalists with an engineer. Mixing and mastering included during booked time.", hourlyPence:STANDARD_STUDIO_HOURLY_PENCE, durations:[60,120,180,240,300,360,420,480] },
  "voiceover": { slug:"voiceover", name:"Voice Over Recording", short:"Voice over and narration recording with a studio engineer. Recording WAV files included; editing and mastering quoted separately.", hourlyPence:6000, durations:[60,120,180,240,300,360,420,480] },
  "dry-hire": { slug:"dry-hire", name:"Studio Dry Hire", short:"Your session. Your engineer. Our studio. Engineer-free studio hire for experienced artists, producers and engineers.", hourlyPence:4000, durations:[120,180,240,300,360,420,480] },
  "full-day": { slug:"full-day", name:"Full Day Studio", short:"Eight hours in the vault for focused recording, development and production.", fixedPence:40000, durations:[480] },
  "artist-development": { slug:"artist-development", name:"Artist Development Session", short:"A focused one-hour session with Nathan or Toni to turn your music, backlog or release problem into a clear plan.", fixedPence:7500, durations:[60] },
  "system-test": { slug:"system-test", name:"30p Test Booking", short:"Temporary checkout used to test the Silkcrayon booking system.", fixedPence:30, durations:[60] },
};
export const BUSINESS_HOURS={0:["10:00","21:00"],1:["10:00","21:00"],2:["10:00","21:00"],3:["10:00","21:00"],4:["10:00","21:00"],5:["10:00","21:00"],6:["10:00","21:00"]};
export function priceFor(s,d){return s.fixedPence??Math.round(d/60*s.hourlyPence)}
export function formatGBP(p){return new Intl.NumberFormat("en-GB",{style:"currency",currency:"GBP",maximumFractionDigits:p%100===0?0:2}).format((p||0)/100)}
