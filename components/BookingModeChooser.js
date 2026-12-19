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
      <button type="button" className={mode==="session"?"selected":""} onClick={()=>setMode("session")} aria-pressed={mode==="session"}><strong>Session</strong><small>Pick a date and time.</small></button>
      <button type="button" className={mode==="pass"?"selected":""} onClick={()=>setMode("pass")} aria-pressed={mode==="pass"}><strong>Hour passes</strong><small>4–8 hours · From {formatGBP(passMinRate)}/hour</small></button>
      <button type="button" className={mode==="gift"?"selected giftMode":"giftMode"} onClick={()=>setMode("gift")} aria-pressed={mode==="gift"}><strong>Gift card</strong><small>{now<Date.parse("2026-12-26T00:00:00Z")?"Give studio time this Christmas.":"Give studio time."}</small></button>
    </div>
    {mode!=="gift" && <a href="/account/book" className="redeemHours">Already have studio hours? <strong>Book with your balance →</strong></a>}
    {mode === "session" ? <BookingFlow promotions={promotions} pricing={pricing} pricingNow={now}/> : mode==="pass" ? <section className="bookingModePass" aria-label="Build your Studio Hour Pass">
      <div className="bookingModePassIntro"><span>STUDIO HOUR PASSES</span><h2>Prepay for 4–8 hours.</h2><p>Split your hours across visits within 30 days. An engineer is included. Four hours cost {formatGBP(passMaxRate)} an hour and eight bring it down to {formatGBP(passMinRate)} (normally {formatGBP(normalRate)}).</p></div>
      <StudioHoursStore key="pass" pass pricingNow={now} hourlyPrice={pricing.studioHourlyPricePence / 100}/>
    </section> : <section className="bookingModePass bookingModeGift" aria-label="Buy a studio gift card">
      <div className="bookingModePassIntro"><span>STUDIO GIFT CARDS</span><h2>Give studio time.</h2><p>Give someone one to eight hours in the studio with an engineer. We’ll email the gift card to them or send it to you to keep it a surprise. They choose when to record.</p></div>
      <StudioHoursStore key="gift" gift pricingNow={now} hourlyPrice={pricing.studioHourlyPricePence / 100}/>
    </section>}
  </div>;
}
