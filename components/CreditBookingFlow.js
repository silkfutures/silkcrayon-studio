"use client";

import {useEffect, useState} from 'react';
import {SERVICES} from '../lib/services';
import {formatUkDate, formatUkDateTime} from '../lib/dates';
import {futureStudioSlot, lastBookingDate} from '../lib/creditBooking';

const recording = SERVICES['vocal-recording'];
const fullDay = SERVICES['full-day'];

function quickDates(today) {
  const day = new Date(today + 'T12:00:00Z');
  return Array.from({length:14}, () => {
    const value = day.toISOString().slice(0, 10);
    day.setUTCDate(day.getUTCDate() + 1);
    return value;
  });
}

export default function CreditBookingFlow({credit, today, initialHours = 1}) {
  const {balance, expiries} = credit;
  const days = quickDates(today);
  const initialDuration = recording.durations.includes(initialHours * 60) && initialHours <= balance
    ? initialHours * 60 : 60;
  const [service, setService] = useState(recording.slug);
  const [duration, setDuration] = useState(initialDuration);
  const [date, setDate] = useState(lastBookingDate(credit, initialDuration/60) === today ? today : days[1]);
  const [slot, setSlot] = useState(null);
  const [diary, setDiary] = useState(null);
  const [retry, setRetry] = useState(0);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const needed = duration / 60;
  const latest = lastBookingDate(credit, needed);
  const validDate = date >= today && (!latest || date <= latest);
  const query = validDate ? `date=${date}&service=${service}&duration=${duration}` : '';
  const current = query && diary?.query === query ? diary : null;

  function resetSelection() {
    setSlot(null);
    setError('');
    setDiary(null);
    setRetry(n => n + 1);
  }

  useEffect(() => {
    if (!query) return;
    const controller = new AbortController();
    async function checkDiary() {
      try {
        const response = await fetch('/api/availability?' + query, {signal:controller.signal, cache:'no-store'});
        const data = await response.json();
        if (!response.ok || !Array.isArray(data.slots)) throw new Error();
        const slots = data.slots.filter(item => futureStudioSlot(date, item.start));
        if (!controller.signal.aborted) setDiary({query, slots});
      } catch {
        if (!controller.signal.aborted) setDiary({query, error:true});
      }
    }
    checkDiary();
    return () => controller.abort();
  }, [query, date, retry]);

  async function book() {
    if (busy || !slot || !current?.slots?.includes(slot)) return;
    setBusy(true);
    setError('');
    try {
      const response = await fetch('/api/customer/credits-booking', {
        method:'POST',
        headers:{'content-type':'application/json'},
        body:JSON.stringify({service, duration, date, start:slot.start, end:slot.end})
      });
      const result = await response.json();
      if (!response.ok || !result.ok) {
        if (response.status === 401) {window.location.assign('/account/login?next=book');return;}
        if (response.status === 409) resetSelection();
        setError(result.error || 'Could not confirm this booking. Check My Studio before retrying.');
        return;
      }
      setDone(true);
      window.location.assign('/account?credits=booked');
    } catch {
      setError('We lost the connection. Check your sessions in My Studio before trying again.');
    } finally {
      setBusy(false);
    }
  }

  if (done) return <div className="portalNotice success" role="status"><b>Session confirmed.</b><a href="/account">View My Studio</a></div>;

  return <div className="creditBookFlow">
    <div className="creditBalanceBar"><span>Available</span><b>{balance}h</b></div>
    {expiries.map(({hours, expiresAt}, i) => <p key={i}>{hours}h of pass credit expires {formatUkDateTime(expiresAt)} UK time.</p>)}

    <div className="creditStep">
      <small>01</small><h2>Choose session</h2>
      <div className="optionGrid">
        {[recording, fullDay].filter(s => s.durations[0] <= balance * 60).map(s =>
          <button type="button" key={s.slug} disabled={busy} aria-pressed={service === s.slug}
            className={`option ${service === s.slug ? 'active' : ''}`}
            onClick={() => {if (s.slug !== service) {resetSelection(); setService(s.slug); setDuration(s.durations[0]);}}}>
            <b>{s.name}</b>
          </button>)}
      </div>
    </div>
    <div className="creditStep">
      <small>02</small><h2>Choose hours</h2>
      <div className="durationRow">
        {SERVICES[service].durations.filter(x => x <= balance * 60).map(x =>
          <button type="button" key={x} disabled={busy} aria-pressed={duration === x}
            className={duration === x ? 'activePill' : 'pill'}
            onClick={() => {if (x !== duration) {resetSelection(); setDuration(x);}}}>
            {x/60} {x === 60 ? 'hour' : 'hours'}
          </button>)}
      </div>
    </div>
    <div className="creditStep">
      <small>03</small><h2>Pick a day</h2>
      <div className="dateGrid">
        {days.filter(d => !latest || d <= latest).map(d => {
          const day = new Date(d + 'T12:00:00Z');
          return <button type="button" key={d} disabled={busy} aria-pressed={date === d}
            className={`dateCard ${date === d ? 'selected' : ''}`}
            onClick={() => {if (d !== date) {resetSelection(); setDate(d);}}}>
            <span>{day.toLocaleDateString('en-GB', {weekday:'short', timeZone:'UTC'})}</span>
            <b>{day.getUTCDate()}</b>
            <small>{day.toLocaleDateString('en-GB', {month:'short', timeZone:'UTC'})}</small>
          </button>;
        })}
      </div>
      <label className="field">
        <span>Choose from the calendar</span>
        <input type="date" min={today} max={latest} value={date} disabled={busy}
          onChange={event => {resetSelection(); setDate(event.target.value);}}/>
      </label>
      {latest && <p>Choose a session by {formatUkDate(latest, {year:true})} to use these hours.</p>}
    </div>
    <div className="creditStep">
      <small>04</small><h2>Pick a time</h2>
      {!validDate ? <p role="alert">Choose an available date within your booking window.</p>
        : !current ? <p role="status">Checking the diary…</p>
        : current.error ? <div role="alert"><p>We couldn’t load the diary for this day.</p><button type="button" className="pill" onClick={resetSelection}>Try again</button></div>
        : !current.slots.length ? <p role="status">No times left for this session on {formatUkDate(date)}. Try another date or a shorter session.</p>
        : <><p>{formatUkDate(date)} · UK time</p><div className="slotGrid">
            {current.slots.map(s => <button type="button" key={s.start} disabled={busy}
              className={`slot ${slot === s ? 'selected' : ''}`} aria-pressed={slot === s}
              onClick={() => {setSlot(s); setError('');}}>{s.start}</button>)}
          </div></>}
    </div>
    {error && <div role="alert" className="errorBox">{error} <a href="/account">My Studio →</a></div>}
    <div className="creditCheckout">
      <div><small>{slot ? `${formatUkDate(date, {short:true})} · ${slot.start}–${slot.end}` : 'Uses from your balance'}</small>
        <b>{needed} studio hour{needed === 1 ? '' : 's'}</b></div>
      <button type="button" className="button primary" disabled={busy || !slot || !current?.slots?.includes(slot)} onClick={book}>
        {busy ? 'Booking…' : 'Book with hours →'}
      </button>
    </div>
  </div>;
}
