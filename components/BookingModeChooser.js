"use client";

import {useStudioPricingClock} from "./useStudioPricingClock";
import { useState } from "react";
import {studioPassHourlyPence} from "../lib/studioPassPricing";
import {formatGBP} from "../lib/services";
import BookingFlow from "./BookingFlow";
import StudioHoursStore from "./StudioHoursStore";

/** Top-of-booking choice. Keep the normal booking flow mounted only in session mode. */
export default function BookingModeChooser({promotions, pricing, pricingNow}) {
  const now = useStudioPricingClock(pricingNow);
  const [mode, setMode] = useState("session");
  return <div className="bookingMode">
    <div className="bookingModeSwitch" role="group" aria-label="Booking type">
      <button type="button" className={mode==="session"?"selected":""} onClick={()=>setMode("session")} aria-pressed={mode==="session"}><strong>Book a session</strong><small>Choose a date and time.</small></button>
      <button type="button" className={mode==="pass"?"selected":""} onClick={()=>setMode("pass")} aria-pressed={mode==="pass"}><strong>Hour passes</strong><small>Prepay hours. Book across visits.</small></button>
    </div>
    {mode === "session" ? <BookingFlow promotions={promotions} pricing={pricing} pricingNow={now}/> : <section className="bookingModePass" aria-label="Build your Studio Hour Pass">
      <div className="bookingModePassIntro"><span>STUDIO HOUR PASSES</span><h2>Make time for the music.</h2><p>4–8 hours at {formatGBP(studioPassHourlyPence(now))}/hour. Engineer included. Use within 30 days.</p></div>
      <StudioHoursStore pass pricingNow={now} hourlyPrice={pricing.studioHourlyPricePence / 100}/>
    </section>}
  </div>;
}
