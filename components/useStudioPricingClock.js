'use client';
import { useEffect, useState } from 'react';
import { RECORDING_OFFER_END_MS } from '../lib/recordingOffer';

export function useStudioPricingClock(initialNow) {
 const [now, setNow] = useState(() => initialNow ?? Date.now());
 useEffect(() => {
  let timer;
  function refresh() {
   clearTimeout(timer);
   const current = Date.now();
   setNow(current);
   if (current < RECORDING_OFFER_END_MS) {
    timer = setTimeout(refresh, Math.min(RECORDING_OFFER_END_MS - current, 2_147_483_647));
   }
  }
  refresh();
  window.addEventListener('focus', refresh);
  return () => { clearTimeout(timer); window.removeEventListener('focus', refresh); };
 }, []);
 return now;
}
