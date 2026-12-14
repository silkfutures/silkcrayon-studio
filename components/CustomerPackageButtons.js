"use client";
import {STUDIO_PASS_HOURS,studioPassPrice,studioPassHourlyPence,studioPassComparisonPrice} from "../lib/studioPassPricing";
import {formatGBP} from "../lib/services";
import {useState} from 'react';
export default function CustomerPackageButtons(){
 const packs=STUDIO_PASS_HOURS.map(hours=>({hours,price:formatGBP(studioPassPrice(hours)),rate:formatGBP(studioPassHourlyPence(hours)),saving:formatGBP(studioPassComparisonPrice(hours)-studioPassPrice(hours))}));
 const [loading,setLoading]=useState(null),[err,setErr]=useState('');
 async function buy(hours){
  setLoading(hours);setErr('');
  try{
   const r=await fetch('/api/customer/packages',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({hours})});
   const j=await r.json();
   if(!r.ok||!j.url)throw new Error(j.error||'Could not start checkout.');
   window.location.href=j.url;
  }catch(e){setErr(e.message||'Could not start checkout.');setLoading(null);}
 }
 return <><div className="portalPackageGrid">{packs.map(p=><button type="button" className={`portalPackage ${p.hours===8?'featured':''}`} key={p.hours} onClick={()=>buy(p.hours)} disabled={!!loading}><small>{p.rate}/hr · Save {p.saving}</small><b>{p.hours} HOURS</b><strong>{p.price}</strong><span>{loading===p.hours?'Opening checkout…':'Buy hours →'}</span></button>)}</div>{err&&<p className="errorBox">{err}</p>}</>;
}
