"use client";
import {useEffect,useMemo,useState} from 'react';
const services={"vocal-recording":{name:'Studio Recording',durations:[60,120,180,240,300,360,420,480]},"full-day":{name:'Full Day Studio',durations:[480]}};
function days(n=14){
 const today=new Intl.DateTimeFormat('en-CA',{year:'numeric',month:'2-digit',day:'2-digit',timeZone:'Europe/London'}).format(new Date());
 const d=new Date(today+'T12:00:00Z'),a=[];
 for(let i=0;i<n;i++){d.setUTCDate(d.getUTCDate()+1);a.push(d.toISOString().slice(0,10));}
 return a;
}
const display=(date,opts)=>new Intl.DateTimeFormat('en-GB',{...opts,timeZone:'UTC'}).format(new Date(date+'T12:00:00Z'));
const dl=m=>m===60?'1 hour':m===480?'8 hours':`${m/60} hours`;
export default function CreditBookingFlow({balance,initialHours=1}){
 const quick=useMemo(()=>days(),[]),requested=Number(initialHours)*60;
 const initialDuration=services['vocal-recording'].durations.includes(requested)&&requested/60<=balance?requested:60;
 const [service,setService]=useState('vocal-recording'),[duration,setDuration]=useState(initialDuration),[date,setDate]=useState(quick[0]),[slots,setSlots]=useState([]),[slot,setSlot]=useState(null),[loading,setLoading]=useState(false),[availabilityError,setAvailabilityError]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false),[done,setDone]=useState(false),[refresh,setRefresh]=useState(0);
 useEffect(()=>{
  const controller=new AbortController();
  setLoading(true);setSlot(null);setSlots([]);setAvailabilityError('');
  if(!date){setLoading(false);return ()=>controller.abort();}
  fetch(`/api/availability?date=${encodeURIComponent(date)}&service=${service}&duration=${duration}`,{signal:controller.signal,cache:'no-store'})
   .then(async r=>{const j=await r.json();if(!r.ok)throw new Error(j.error||'Could not load availability.');if(!controller.signal.aborted)setSlots(j.slots||[]);})
   .catch(e=>{if(!controller.signal.aborted)setAvailabilityError(e.message||'Could not load availability.')})
   .finally(()=>{if(!controller.signal.aborted)setLoading(false)});
  return ()=>controller.abort();
 },[date,duration,service,refresh]);
 function changeService(next){setService(next);if(!services[next].durations.includes(duration))setDuration(services[next].durations[0]);setSlot(null);setError('')}
 function changeDuration(next){setDuration(next);setSlot(null);setError('')}
 function changeDate(next){setDate(next);setSlot(null);setError('')}
 async function book(){
  if(!slot||busy||loading||balance<duration/60)return;
  setBusy(true);setError('');
  try{
   const r=await fetch('/api/customer/credits-booking',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({service,duration,date,start:slot.start,end:slot.end})});
   const j=await r.json();
   if(!r.ok){if(r.status===401){location.href='/account/login?next=book';return}throw new Error(j.error||'Could not book.')}
   setDone(true);setTimeout(()=>location.href='/account?credits=booked',700);
  }catch(e){setError(e.message||'Could not book. Please check My Studio before retrying.')}
  finally{setBusy(false)}
 }
 const needed=duration/60;
 return <div className="creditBookFlow">{done?<div className="portalNotice success"><b>Booked.</b><span>Your studio hours have been used and your confirmation email is on its way.</span></div>:<>
  <div className="creditBalanceBar"><span>Available</span><b>{balance}h</b></div>
  {balance<1&&<div className="portalNotice"><b>No bookable hours on this account yet.</b><span>If you just bought a pass, confirm that you signed in with the checkout email. Do not pay again. Refresh once payment is confirmed, or contact the studio.</span></div>}
  <div className="creditStep"><small>01</small><h2>Choose session</h2><div className="optionGrid">{Object.entries(services).map(([k,v])=><button type="button" className={`option ${service===k?'active':''}`} key={k} disabled={busy||(k==='full-day'&&balance<8)} onClick={()=>changeService(k)}><b>{v.name}</b></button>)}</div></div>
  <div className="creditStep"><small>02</small><h2>Choose hours</h2><div className="durationRow">{services[service].durations.map(x=><button type="button" className={duration===x?'activePill':'pill'} key={x} disabled={busy||balance<x/60} onClick={()=>changeDuration(x)}>{dl(x)} · {x/60}h credit</button>)}</div></div>
  <div className="creditStep"><small>03</small><h2>Pick a day</h2><div className="dateGrid">{quick.map(x=><button type="button" className={`dateCard ${date===x?'selected':''}`} key={x} disabled={busy} onClick={()=>changeDate(x)}><span>{display(x,{weekday:'short'})}</span><b>{display(x,{day:'numeric'})}</b><small>{display(x,{month:'short'})}</small></button>)}</div><label className="field"><span>Or choose another date (UK time)</span><input type="date" min={quick[0]} value={date} disabled={busy} onChange={e=>changeDate(e.target.value)}/></label><p className="muted">30-day passes must be used for sessions within their validity period.</p></div>
  <div className="creditStep"><small>04</small><h2>Pick a time</h2>{loading?<p className="muted">Checking the diary…</p>:availabilityError?<div role="alert" className="errorBox">{availabilityError} <button type="button" className="button outline small" onClick={()=>setRefresh(v=>v+1)}>Retry</button></div>:!slots.length?<p className="muted">{date?'No available times for this duration. Try a different date or fewer hours.':'Choose a date to see available times.'}</p>:<div className="slotGrid">{slots.map(s=><button type="button" className={`slot ${slot?.start===s.start?'selected':''}`} key={s.start} disabled={busy} onClick={()=>setSlot(s)}>{s.start}</button>)}</div>}</div>
  {error&&<div role="alert" className="errorBox">{error}</div>}
  <div className="creditCheckout"><div><small>Uses from your balance</small><b>{needed} studio hour{needed===1?'':'s'}</b></div><button className="button primary" disabled={!slot||balance<needed||busy||loading||!date||date<quick[0]} onClick={book}>{busy?'Booking…':'Book with hours →'}</button></div>
 </>}</div>
}
