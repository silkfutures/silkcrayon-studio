import { formatGBP, SERVICES, priceFor } from "./services.js";
import { dryHireRate, voiceoverRate, recordingRateLabel } from "./publicRates.js";
import { studioPassHourlyPence, studioPassPrice } from "./studioPassPricing.js";

export const recordingUrl = "/booking?service=vocal-recording&duration=60";
export const voiceUrl = "/booking?service=voiceover&duration=60";

export function studioDirectory(pricing) {
  const minimum = formatGBP(priceFor(SERVICES["dry-hire"], 120));
  const sessions = [
    {
      title: "Studio recording", href: recordingUrl, action: "Check recording times",
      rate: recordingRateLabel(pricing.studioHourlyPricePence),
      short: "Record vocals or instruments with an engineer. We can mix and master during the time you book.",
      description: "Bring a beat, some lyrics or your instrument. Your engineer will record with you and help you choose the takes. We can mix and master during your booked time.",
      detail: "/recording-studio-cardiff", more: "Bringing a band? Check your setup"
    },
    {
      title: "Studio dry hire", href: "/dry-hire-cardiff", action: "See dry hire details",
      rate: dryHireRate + "/hour · 2h minimum",
      short: "Run the room yourself or bring your own engineer. The minimum booking is " + minimum + ".",
      description: "Run the session yourself or bring your own engineer. You get the room, booth and monitoring for at least two hours (" + minimum + "). The lead hirer must be 18 or over and complete photo ID verification if needed."
    },
    {
      title: "Voiceover & narration", href: voiceUrl, action: "Book voiceover",
      rate: voiceoverRate + "/hour",
      description: "Bring your script and a note on how it should sound. Record with an engineer and take away WAV files. We’ll quote separately for editing or mastering.",
      detail: "/voiceover-cardiff", more: "How voiceover sessions work"
    }
  ];
  const studioTime = [
    {
      title: "Studio hour pass", href: "/booking?mode=pass", action: "Compare hour passes",
      rate: "4–8 hours · " + formatGBP(studioPassPrice(4)) + " to " + formatGBP(studioPassPrice(8)),
      description: "Working on a few songs? Split your hours across visits within 30 days. An engineer is included. Four hours cost " + formatGBP(studioPassHourlyPence(4)) + " an hour and eight bring it down to " + formatGBP(studioPassHourlyPence(8)) + " an hour.",
      detail: "/buy-hours", more: "Looking for standard prepaid credit?"
    },
    {
      title: "Studio gift cards", href: "/booking?mode=gift", action: "Give studio time",
      rate: "From " + formatGBP(pricing.studioHourlyPricePence),
      description: "Give someone one to eight hours in the studio with an engineer. We’ll email the gift card to them or send it to you to keep it a surprise. They choose when to record."
    }
  ];
  const projects = [
    {
      title: "Mixing & mastering", href: "/mix-request", action: "Send a rough mix", rate: "Quote per track",
      short: "Already recorded? A rough MP3 or WAV is enough for us to listen and give you a quote.",
      description: "Send a rough MP3 or WAV and tell us what you wish you could hear more clearly. Add a reference track if you have one. We’ll listen and quote for the work your song needs.",
      detail: "/mixing-mastering-cardiff", more: "Explore mixing & mastering"
    },
    {
      title: "Music production", href: "/enquire?type=production", action: "Discuss production", rate: "Quote per project",
      description: "Play us the voice note, beat or half-finished demo you keep coming back to. We’ll work out the arrangement, instruments and studio time with you, then quote for the project.",
      detail: "/music-production-cardiff", more: "Explore music production"
    }
  ];
  return {sessions, studioTime, projects, featured: [sessions[0], sessions[1], projects[0]]};
}
