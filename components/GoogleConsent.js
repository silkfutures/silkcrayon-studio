"use client";
import {useEffect,useState} from "react";
import {usePathname} from "next/navigation";
const COOKIE="sc_google_ads_consent",MAX_AGE=60*60*24*180;
function readConsent(){const value=document.cookie.split("; ").find(x=>x.startsWith(`${COOKIE}=`))?.split("=")[1];return value==="granted"||value==="denied"?value:null}
function update(granted){window.gtag?.("consent","update",{ad_storage:granted?"granted":"denied",analytics_storage:granted?"granted":"denied",ad_user_data:granted?"granted":"denied",ad_personalization:granted?"granted":"denied"})}
export default function GoogleConsent({home=false}){
 const path=usePathname();
 const active=home ? path==="/" : path!=="/";
 const [choice,setChoice]=useState(null);
 useEffect(()=>{
   if(!active)return;
   const saved=readConsent();
   setChoice(saved);
   if(saved)update(saved==="granted");
 },[active]);
 function choose(value){document.cookie=`${COOKIE}=${value}; Path=/; Max-Age=${MAX_AGE}; SameSite=Lax; Secure`;update(value==="granted");window.dispatchEvent(new Event("sc-google-consent-updated"));setChoice(value)}if(choice||!active)return null;
 return <aside className={home?"googleConsent inlineConsent":"googleConsent"} aria-label="Cookie choices"><p>We use optional Google cookies to measure and improve our ads. Booking works either way. <a href="/privacy">Privacy policy</a>.</p><div><button type="button" className="button outline" onClick={()=>choose("denied")}>Decline</button><button type="button" className="button primary" onClick={()=>choose("granted")}>Accept ad cookies</button></div></aside>}
