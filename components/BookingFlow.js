"use client";
import {dryHireRate, voiceoverRate, recordingRateLabel} from "../lib/publicRates";
import {SERVICES, priceFor} from "../lib/services";
import {recordingOfferEligible,standardStudioHourlyPence,recordingOfferPrice} from "../lib/recordingOffer";
import OnsiteCheckout from './OnsiteCheckout';
import FormProtection from './FormProtection';

import { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";

const services = {
 "vocal-recording": {name:"Studio Recording", description:"Record with an engineer. Allow time for mixing or mastering within your session.",durations:[60,120,180,240,300,360,420,480]},
 "voiceover": {name:"Voiceover",description:"Record with an engineer and take away WAV files. Editing and mastering are quoted separately.",durations:[60,120,180,240,300,360,420,480]},
 "full-day": {name:"Full Day Studio",description:"A full day in the studio with an engineer.",durations:[480]},
 "artist-development": {name:"Artist Development",description:"One hour of guidance on your music and releases.",durations:[60]},
 "dry-hire": {name:"Dry Hire",description:"Run the room yourself or bring your own engineer. Two-hour minimum. Lead hirer must be 18 or over.",durations:[120,180,240,300,360,420,480]},
 "system-test": {name:"30p Test Booking",description:"Test checkout.",durations:[60]},
};

function durationLabel(m) { return m >= 60 ? `${m/60} ${m === 60 ? "hour" : "hours"}` : `${m} mins`; }
function isoLocal(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}
function nextBookableDays(count = 18) {
  const out = [];
  const d = new Date();
  d.setHours(12,0,0,0);
  d.setDate(d.getDate() + 1);
  while (out.length < count) {
    if (d.getDay() !== 0) out.push(new Date(d));
    d.setDate(d.getDate() + 1);
  }
  return out;
}
function prettyDay(d) {
  return {
    weekday: d.toLocaleDateString("en-GB", { weekday: "short" }),
    day: d.getDate(),
    month: d.toLocaleDateString("en-GB", { month: "short" }),
  };
}

// Small anonymous events only: never send client details or Stripe identifiers here.
function bookingVisitorContext(){
 let visitorId='';
 try{visitorId=localStorage.getItem('sc_vid')||'';}catch{}
 if(!/^[a-zA-Z0-9_-]{12,100}$/.test(visitorId)){
  visitorId=globalThis.crypto?.randomUUID?.()||`${Date.now()}-${Math.random().toString(36).slice(2)}`;
  try{localStorage.setItem('sc_vid',visitorId);}catch{}
 }
 let campaign={};
 try{campaign=JSON.parse(sessionStorage.getItem('sc_campaign')||'{}')||{};}catch{}
 let referrerHost='';
 try{referrerHost=document.referrer?new URL(document.referrer).hostname:'';}catch{}
 return {visitorId,utmSource:campaign.utm_source||'',utmMedium:campaign.utm_medium||'',utmCampaign:campaign.utm_campaign||'',referrerHost};
}
function recordBookingStep(eventName,service){
 try{
  const context=bookingVisitorContext();
  fetch('/api/booking-funnel',{method:'POST',headers:{'content-type':'application/json'},keepalive:true,
   body:JSON.stringify({...context,eventName,service})}).catch(()=>{});
 }catch{}
}

export default function BookingFlow({promotions=[],pricing={},pricingNow}) {
  const params = useSearchParams();
  const showTest = params.get("test") === "1";
  const requestedService=params.get("service");
  const promo=null;
  const publicServices = ["vocal-recording", "voiceover", "dry-hire"];
  const initial = requestedService && (publicServices.includes(requestedService) || (requestedService === "system-test" && showTest)) ? requestedService : "vocal-recording";
  const quickDates = useMemo(() => nextBookableDays(18), []);
  const [service, setService] = useState(initial);
  const [alternatives, setAlternatives] = useState([]);
  const [findingAlternatives, setFindingAlternatives] = useState(false);
  const [alternativeError, setAlternativeError] = useState('');
  useEffect(()=>{recordBookingStep('booking_view',initial);},[]);
  const requestedDuration=Number(params.get("duration"));
  const initialDuration = services[initial].durations.includes(requestedDuration)
    ? requestedDuration
    : services[initial].durations[0];
  const [duration, setDuration] = useState(initialDuration);
  const [date, setDate] = useState(() => isoLocal(nextBookableDays(1)[0]));
  const [slots, setSlots] = useState([]);
  const [slot, setSlot] = useState(null);
  const [loadingSlots, setLoadingSlots] = useState(true);
  const [availabilityError, setAvailabilityError] = useState("");
  const [error, setError] = useState("");
  const [checkout,setCheckout]=useState(null);
  const [discountInput,setDiscountInput]=useState('');
  const [appliedDiscount,setAppliedDiscount]=useState(null);
  const [discountError,setDiscountError]=useState('');
  const [discountBusy,setDiscountBusy]=useState(false);
  async function applyDiscount(){
    setDiscountBusy(true);setDiscountError('');setAppliedDiscount(null);
    try{
      const response=await fetch('/api/checkout/promotion',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({code:discountInput,service,duration})});
      const result=await response.json();
      if(!response.ok)throw new Error(result.error||'Code not valid.');
      setAppliedDiscount(result);
    }catch(e){setDiscountError(e.message||'Could not apply code.');}
    finally{setDiscountBusy(false);}
  }
  useEffect(()=>{setAppliedDiscount(null);setDiscountError('');},[service,duration]);
  const [submitting, setSubmitting] = useState(false);
  const [detailsReady, setDetailsReady] = useState(false);
  const [engineers, setEngineers] = useState([]);
  const availabilityRequest = useRef(0);

  function chooseService(slug) {
    // The availability effect only reruns when the date, duration or service changes.
    if (slug === service) return;
    const next=services[slug];
    if(!next) return;
    setAvailabilityError("");
    setDetailsReady(false);
    setSlots([]);
    setSlot(null);
    // Set service + its valid default duration in the same interaction so an
    // intermediate "new service / old duration" request can never be sent.
    setService(slug);
    recordBookingStep('service_selected',slug);
    setDuration(next.durations[0]);
  }
  useEffect(() => { fetch("/api/public/engineers").then(r=>r.json()).then(j=>setEngineers(j.engineers||[])).catch(()=>setEngineers([])); }, []);
  useEffect(() => {
    const currentService=services[service];
    if (!date) {
      setSlots([]);
      setSlot(null);
      setAvailabilityError("");
      setLoadingSlots(false);
      return;
    }
    if (!currentService || !currentService.durations.includes(Number(duration))) return;

    const requestId=++availabilityRequest.current;
    const controller=new AbortController();
    setLoadingSlots(true);
    setFindingAlternatives(false);
    setAlternatives([]);
    setAlternativeError('');
    setSlot(null);
    setSlots([]);
    setAvailabilityError("");
    setError("");

    const q=new URLSearchParams({date,service,duration:String(duration)});
    fetch(`/api/availability?${q.toString()}`,{signal:controller.signal})
      .then(async r => {
        const j=await r.json().catch(()=>({}));
        if (!r.ok) throw new Error(j.error || "Could not load availability");
        return j;
      })
      .then(j => {
        if(requestId!==availabilityRequest.current) return;
        const available=Array.isArray(j.slots)?j.slots:[];
        setSlots(available);
        if(!available.length){
          recordBookingStep('no_availability',service);
          setFindingAlternatives(true);
          fetch(`/api/availability/next?${new URLSearchParams({after:date,service,duration:String(duration)})}`,{signal:controller.signal})
           .then(async r=>{if(!r.ok)throw new Error('Alternative times could not be loaded.');return r.json();})
           .then(next=>{if(requestId===availabilityRequest.current)setAlternatives(next.alternatives||[]);})
           .catch(e=>{if(e?.name!=='AbortError'&&requestId===availabilityRequest.current)setAlternativeError('Try another date or contact the studio.');})
           .finally(()=>{if(requestId===availabilityRequest.current)setFindingAlternatives(false);});
        }
      })
      .catch(e => {
        if(e?.name==="AbortError"||requestId!==availabilityRequest.current) return;
        setSlots([]);
        setAvailabilityError(e.message || "Could not load availability");
      })
      .finally(() => {
        if(requestId===availabilityRequest.current)setLoadingSlots(false);
      });

    return () => controller.abort();
  }, [date, duration, service]);

  const minDate = useMemo(() => isoLocal(new Date()), []);

  async function submit(e) {
    e.preventDefault();
    if (!slot) return setError("Choose a time first.");
    setSubmitting(true); setError("");
    const fd = new FormData(e.currentTarget);
    const body = Object.fromEntries(fd.entries());
    body.checkoutMode=e.nativeEvent.submitter?.value==='hosted'?'hosted':'onsite';
    body.promotionCode=appliedDiscount?.code||'';
    body.service = service; body.duration = duration; body.date = date; body.start = slot.start; body.end = slot.end;
    const tracking=bookingVisitorContext();
    body.analyticsVisitorId=tracking.visitorId;
    body.analyticsSource=tracking.utmSource;
    body.analyticsMedium=tracking.utmMedium;
    body.analyticsCampaign=tracking.utmCampaign;
    body.analyticsReferrerHost=tracking.referrerHost;
    body.marketingConsent = fd.get("marketingConsent") === "on";
    body.smsServiceConsent = Boolean(String(body.phone||"").trim());
    body.smsMarketingConsent = fd.get("smsMarketingConsent") === "on";
    if(service==="dry-hire"){ body.preferredEngineerUserId=""; body.preferredEngineerName=""; }
    else body.preferredEngineerName = engineers.find(x=>x.id===body.preferredEngineerUserId)?.name || "";
    body.policyAccepted = fd.get("policyAccepted") === "on"; body.harmfulMusicPolicy = body.policyAccepted;
    body.dryHireAccepted = fd.get("dryHireAccepted") === "on";
    body.dryHireAgeAccepted = fd.get("dryHireAgeAccepted") === "on";
    try {
      const res = await fetch("/api/checkout", { method:"POST", headers:{"content-type":"application/json"}, body:JSON.stringify(body) });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not create booking");
      if(data.clientSecret){setCheckout(data);setSubmitting(false);}else window.location.href = data.url;
    } catch (e) { setError(e.message); setSubmitting(false); }
  }

  function updateReadiness(e) {
    const form = e.currentTarget;
    const fullName = form.elements.fullName?.value?.trim();
    const email = form.elements.email?.value?.trim();
    const policy = form.elements.policyAccepted?.checked;
    const dryHirePolicy = service!=="dry-hire" || form.elements.dryHireAccepted?.checked;
    const dryHireAge = service!=="dry-hire" || form.elements.dryHireAgeAccepted?.checked;
    const dryHireContact = service!=="dry-hire" || (form.elements.phone?.value?.trim() && form.elements.postcode?.value?.trim());
    setDetailsReady(Boolean(fullName && email && policy && dryHirePolicy && dryHireAge && dryHireContact && form.elements.email?.checkValidity()));
  }

  const checkoutReady = Boolean(slot && detailsReady);
  const money=p=>`£${(Number(p||0)/100).toFixed(Number(p||0)%100?2:0)}`;
  const offerEligible=(slug, minutes)=>recordingOfferEligible(slug, minutes, pricingNow);
  const standardRecordingPrice=d=>Math.round(Number(d)/60*(standardStudioHourlyPence(pricing.studioHourlyPricePence,pricingNow)));
  const livePrice=(slug,d)=>{
    if(slug==="system-test") return "£0.30";
    if(slug==="full-day") return money(pricing.fullDayPricePence||40000);
    if(slug==="artist-development") return "£75";
    if(slug==="voiceover" || slug==="dry-hire") return money(priceFor(SERVICES[slug],d));
    return money(offerEligible(slug,d)?recordingOfferPrice(d):standardRecordingPrice(d));
  };
  const serviceCardPrice=slug=>{
    if(slug==="artist-development") return "£75 · 60 minutes";
    if(slug==="full-day") return `${money(pricing.fullDayPricePence||40000)} · 8 hours`;
    if(slug==="system-test") return "£0.30";
    if(slug==="voiceover") return `${voiceoverRate}/hour`;
    if(slug==="dry-hire") return `${dryHireRate}/hour`;
    return recordingRateLabel(pricing.studioHourlyPricePence,pricingNow);
  };

  const dateLabel = date && new Date(date + "T12:00:00Z").toLocaleDateString("en-GB", {
    weekday: "short", day: "numeric", month: "short", timeZone: "Europe/London",
  });
  const diaryStatus = !date ? "Choose a date above to see available times."
    : loadingSlots ? "Checking the diary…"
    : availabilityError ? ""
    : slot ? `Selected ${dateLabel} at ${slot.start} · ${durationLabel(duration)} · Cardiff time`
    : slots.length ? `${dateLabel} · ${slots.length} start ${slots.length === 1 ? "time" : "times"} available · Cardiff time`
    : `No times available on ${dateLabel}.${findingAlternatives ? " Looking for the next openings…" : ""}`;

  return (
    <><form style={checkout?{display:"none"}:undefined} className="bookingPanel" onSubmit={submit} onInput={updateReadiness} onChange={updateReadiness}><FormProtection/>
      <div className="bookingSection"><span className="step">01</span><div><h2>Choose your session</h2><div className="optionGrid">{Object.entries(services).filter(([slug])=>publicServices.includes(slug)||(showTest&&slug==="system-test")).map(([slug,s])=><button type="button" key={slug} aria-pressed={service===slug} className={`option ${service===slug?"active":""} ${slug==="vocal-recording"&&promo?"hasPromoSticker":""}`} onClick={()=>chooseService(slug)}><span className="serviceChoiceHeading"><b>{s.name}</b><strong>{serviceCardPrice(slug)}</strong></span><span className="serviceDescription">{s.description}</span>{slug==="vocal-recording"&&promo&&<span className="promoSticker"><i>RELAUNCH</i><strong>2 HOURS</strong><em>£{promo.offerPricePence/100}</em></span>}</button>)}</div><p className="bookingAsk">
        {service === "vocal-recording" && <>Recording a band? <a href="/enquire">Check your setup with us first</a>.{" "}</>}
        <a href="/enquire?call=1">Request a call</a>
      </p></div></div>


      <div className="bookingSection"><span className="step">02</span><div><h2>Duration & date</h2><div className="durationRow" role="group" aria-label="Session length and price">{services[service].durations.map(d=>{const offer=offerEligible(service,d)?{offerPricePence:recordingOfferPrice(d),normalPricePence:standardRecordingPrice(d)}:null;return <button type="button" className={`${duration===d?"activePill":"pill"} ${offer?"offerPill":""}`} key={d} aria-pressed={duration===d} onClick={()=>setDuration(d)}><span>{durationLabel(d)} · {offer?money(offer.offerPricePence):livePrice(service,d)}</span>{offer&&<small><s>{money(offer.normalPricePence)}</s> · Save {money(offer.normalPricePence-offer.offerPricePence)}</small>}</button>})}</div>
        <p className="dateHint">Choose a day<span className="dateScrollHint"> · Scroll for more dates →</span></p>
        <div className="dateGrid" role="group" aria-label="Session date">{quickDates.map(d=>{const v=isoLocal(d); const p=prettyDay(d); return <button type="button" key={v} aria-pressed={date===v} className={`dateCard ${date===v?"selected":""}`} onClick={()=>setDate(v)}><span>{p.weekday}</span><b>{p.day}</b><small>{p.month}</small></button>})}</div>
        <details className="moreDates"><summary>Choose a later date</summary><label className="field"><span>Date</span><input type="date" value={date} min={minDate} onChange={e=>setDate(e.target.value)} required /></label></details>
      </div></div>

      <div className="bookingSection"><span className="step">03</span><div><h2>Pick a time</h2>
        <p className="diaryStatus" role="status" aria-atomic="true">{diaryStatus}</p>
        {!date || loadingSlots ? null : availabilityError ? <div className="inlineError" role="alert"><b>We couldn’t load the diary.</b><span>{availabilityError}</span><small>Try the date again. If it keeps happening, contact Silkcrayon and we’ll help you book.</small></div> : <div className="slotGrid" role="group" aria-label="Session start time">{slots.length ? slots.map(s=><button type="button" aria-pressed={slot?.start===s.start} className={`slot ${slot?.start===s.start?"selected":""}`} onClick={()=>{setSlot(s);recordBookingStep("slot_selected",service);}} key={s.start}>{s.start}</button>) : <div className="alternativeDates" role="status">
 {alternatives.length>0&&<><strong>Next available dates</strong><div className="alternativeDateGrid">{alternatives.map(a=><button type="button" key={a.date} onClick={()=>setDate(a.date)}><b>{new Date(a.date+'T12:00:00Z').toLocaleDateString('en-GB',{weekday:'short',day:'numeric',month:'short'})}</b><small>{a.slots.map(x=>x.start).slice(0,2).join(' · ')}{a.slots.length>2?' + more':''}</small></button>)}</div></>}
 {alternativeError&&<p className="muted">{alternativeError}</p>}
 <a href="/enquire?call=1">Need another time? Ask us →</a>
 </div>}</div>}
      </div></div>

      <div className="bookingSection"><span className="step">04</span><div><h2>Tell us about you</h2><div className="formGrid"><label className="field"><span>Your name (required)</span><input name="fullName" autoComplete="name" required /></label><label className="field"><span>Artist name (optional)</span><input name="artistName" /></label><label className="field"><span>Email (required)</span><input name="email" type="email" autoComplete="email" required /></label><label className="field"><span>Phone {service==="dry-hire" ? "(required for dry hire)" : "(optional)"}</span><input name="phone" type="tel" autoComplete="tel" required={service==="dry-hire"} /></label>{service==="dry-hire"&&<label className="field"><span>Home postcode (required)</span><input name="postcode" autoComplete="postal-code" required placeholder="e.g. CF10 5EQ" /></label>}</div><details className="bookingOptionalDetails"><summary>{service==="dry-hire" ? "Add creative details" : "Add creative details or choose an engineer"} <span>Optional</span></summary><div className="formGrid">
<label className="field"><span>{service==="voiceover"?"Project / recording type":"Genre / style"}</span><input name="genre" placeholder={service==="voiceover"?"e.g. advert, narration, audiobook":""}/></label>
<label className="field"><span>Instagram / social handle</span><input name="instagram" placeholder="@artist" autoCapitalize="none"/></label>
{service!=="dry-hire"&&<label className="field"><span>Preferred engineer</span><select name="preferredEngineerUserId"><option value="">No preference — assign anyone</option>{engineers.map(e=><option value={e.id} key={e.id}>{e.name}</option>)}</select></label>}
<label className="field full"><span>Anything we should know?</span><textarea name="notes" rows="2" placeholder="Your goals, recording requirements or references (optional)."/></label>
</div></details>{service==="dry-hire"&&<div className="dryHireBookingNotice"><b>Dry Hire · {dryHireRate}/hr · 2-hour minimum</b><p>No Silkcrayon engineer is included. You or your own engineer must be able to operate the session. Silkcrayon staff may remain on-site and will manage access to the studio.</p><label className="check policyCheck"><input type="checkbox" name="dryHireAgeAccepted" required/> <span><b>I am the lead hirer and I am 18 or over.</b> I understand Silkcrayon requires photo-ID verification before dry-hire access.</span></label><label className="check policyCheck"><input type="checkbox" name="dryHireAccepted" required/> <span><b>I agree to the <a href="/dry-hire-terms" target="_blank">Dry Hire Terms</a>.</b> I understand that I am responsible for the room, equipment and guests during the hire and that engineer/production services are not included.</span></label></div>}<label className="check policyCheck"><input type="checkbox" name="policyAccepted" required/> <span><b>I agree to Silkcrayon’s <a href="/terms" target="_blank">Terms & Conditions</a>, <a href="/cancellation-policy" target="_blank">Cancellation Policy</a> and <a href="/no-harmful-music-policy" target="_blank">No Harmful Music Policy</a>.</b> I have also read the <a href="/privacy" target="_blank">Privacy Policy</a>.</span></label><div className="communicationChoices"><p className="serviceTextNote">If you add a mobile number, Silkcrayon may send essential booking confirmations and reminders. These messages are about your session only.</p><details className="marketingPreferences"><summary>Studio offers & updates <span>Optional</span></summary><p>Choose how you’d like to hear about future offers. These are separate from essential booking emails.</p><label className="check compactChoice signupReward"><input type="checkbox" name="marketingConsent"/> <span><b>Email — get 5% off your next session</b><small>Join the Silkcrayon list. Your one-time 5% reward is saved to your account automatically.</small></span></label><label className="check compactChoice"><input type="checkbox" name="smsMarketingConsent"/> <span>Text message <small>Reply STOP to opt out.</small></span></label></details></div></div></div>
      {service==="artist-development"&&<div className="bookingSection artistDevelopmentQuestions"><span className="step">05</span><div><p className="eyebrow">Before your development session</p><h2>Give us the useful context.</h2><p className="muted">You do not need polished answers. This simply helps Nathan or Toni prepare for the conversation.</p><div className="formGrid"><label className="field full"><span>What are you trying to achieve?</span><textarea name="developmentGoal" rows="3" required placeholder="For example: release my first single, choose from a backlog, build confidence or understand Spotify distribution."/></label><label className="field full"><span>What is currently stopping you?</span><textarea name="developmentBlocker" rows="3" required placeholder="Tell us honestly—time, fear, perfectionism, organisation, technical knowledge or something else."/></label><label className="field"><span>How much unreleased music do you have? <small>Optional</small></span><input name="developmentBacklog" placeholder="e.g. 3 finished songs and 10 demos"/></label><label className="field"><span>Music or artist link <small>Optional</small></span><input name="developmentMusicLink" type="url" placeholder="Spotify, SoundCloud or private link"/></label><label className="field full"><span>What would make this hour feel worthwhile?</span><textarea name="developmentOutcome" rows="3" required/></label><label className="field"><span>Session format</span><select name="developmentFormat" defaultValue="in_person"><option value="in_person">In person at Silkcrayon</option><option value="online">Online video call</option></select></label></div></div></div>}
      {error && <div className="errorBox" role="alert">{error}</div>}

      <div className={`checkoutBar${checkoutReady?" ready":""}`}><div><small>Your booking</small><b>{services[service].name} · {durationLabel(duration)} · {appliedDiscount?money(appliedDiscount.offerPricePence):livePrice(service,duration)}</b>{offerEligible(service,duration)&&<small><s>{money(standardRecordingPrice(duration))}</s> · You save {money(standardRecordingPrice(duration)-recordingOfferPrice(duration))}</small>}<small>{slot?`${dateLabel} at ${slot.start} · Cardiff time`:"Choose a date and time above."}</small>{!detailsReady&&<small>{service==="dry-hire" ? "Enter your name, email, phone and postcode, then review the dry hire and booking terms." : "Enter your name and email, and accept the booking terms above."}</small>}</div><button type="submit" className="button primary" disabled={submitting}>{submitting?"Opening secure checkout…":"Continue to Apple Pay / card →"}</button></div>
      <button type="submit" value="hosted" className="onsiteHostedFallback" disabled={submitting}>Use separate Stripe checkout</button>
    </form>{checkout&&<OnsiteCheckout checkout={checkout} onBack={()=>{setCheckout(null);setError("");}}/>}</>
  );
}
