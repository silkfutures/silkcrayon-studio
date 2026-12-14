'use client';
import {usePathname} from 'next/navigation';
import {useState} from 'react';
import {STUDIO_PHONE_LABEL,STUDIO_TEL_URL,STUDIO_SMS_URL} from '../lib/studioContact';
export default function StudioContact(){
 const path=usePathname(),[open,setOpen]=useState(false);
 if(['/admin','/account','/login','/staff'].some(p=>path?.startsWith(p)))return null;
 return <aside className="studioContact" aria-label="Contact Silkcrayon"><button type="button" aria-expanded={open} aria-controls="studio-contact-options" onClick={()=>setOpen(!open)}><span className="studioContactPrompt">Questions? </span><b>Call or text</b> {open?'−':'+'}</button>{open&&<div id="studio-contact-options"><a href={STUDIO_TEL_URL}>Call {STUDIO_PHONE_LABEL}</a><a href={STUDIO_SMS_URL}>Text the studio</a></div>}</aside>;
}
