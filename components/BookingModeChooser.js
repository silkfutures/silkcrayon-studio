"use client";

import {useStudioPricingClock} from "./useStudioPricingClock";
import {useState} from "react";
import {useSearchParams} from "next/navigation";
import {studioPassHourlyPence,studioPassComparisonPrice} from "../lib/studioPassPricing";
import {formatGBP} from "../lib/services";
import BookingFlow from "./BookingFlow";
import StudioHoursStore from "./StudioHoursStore";

export default function BookingModeChooser({promotions, pricing, pricingNow}) {
  const now = useStudioPricingClock(pricingNow);
  const requestedMode = useSearchParams().get("mode");
  const [mode, setMode] = useState(requestedMode === "gift" || requestedMode === "pass" ? requestedMode : "session");
  const passMinRate = studioPassHourlyPence(8);
  const passMaxRate = studioPassHourlyPence(4);
  const normalRate = studioPassComparisonPrice(1);
  return <div className="bookingMode">
    <div className="bookingModeSwitch" role="group" aria-label="Booking type">
      <button type="button" className={mode==="session"?"selected":""} onClick={()=>setMode("session")} aria-pressed={mode==="session"}><strong>Book a session</strong><small>Choose a date and time.</small></button>
      <button type="button" className={mode==="pass"?"selected":""} onClick={()=>setMode("pass")} aria-pressed={mode==="pass"}><strong>Hour passes</strong><small>{formatGBP(passMaxRate)}–{formatGBP(passMinRate)}/hr · Buy more, save more</small></button>
      <button type="button" className={mode==="gift"?"selected giftMode":"giftMode"} onClick={()=>setMode("gift")} aria-pressed={mode==="gift"}><strong>Gift card</strong><small>{now<Date.parse("2026-12-26T00:00:00Z")?"Give studio time this Christmas.":"Give studio time."}</small></button>
    </div>
    {mode === "session" ? <BookingFlow promotions={promotions} pricing={pricing} pricingNow={now}/> : mode==="pass" ? <section className="bookingModePass" aria-label="Build your Studio Hour Pass">
      <div className="bookingModePassIntro"><span>STUDIO HOUR PASSES</span><h2>Make time for the music.</h2><p>Buy 4–8 hours and your rate drops from {formatGBP(passMaxRate)} to {formatGBP(passMinRate)}/hour (normally {formatGBP(normalRate)}). Engineer included. Use within 30 days.</p></div>
      <StudioHoursStore key="pass" pass pricingNow={now} hourlyPrice={pricing.studioHourlyPricePence / 100}/>
    </section> : <section className="bookingModePass bookingModeGift" aria-label="Buy a studio gift card">
      <div className="bookingModePassIntro"><span>STUDIO GIFT CARDS</span><h2>Give them somewhere to create.</h2><p>Gift 1–8 hours of recording with an engineer. They choose the date. Send their gift by email now or keep it a surprise by having it emailed to yourself.</p></div>
      <StudioHoursStore key="gift" gift pricingNow={now} hourlyPrice={pricing.studioHourlyPricePence / 100}/>
    </section>}
  </div>;
}
