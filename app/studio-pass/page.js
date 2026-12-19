import Link from 'next/link';
import StudioHoursStore from '../../components/StudioHoursStore';
import {getStudioSettings} from '../../lib/studioSettings';
import {getStripe} from '../../lib/stripe';
import {paidStudioStoreCheckout} from '../../lib/studioGift';
export const dynamic='force-dynamic';
export const metadata={title:'Studio Pass | Silkcrayon',robots:{index:false,follow:false}};
export default async function Page({searchParams}){
 const p=await searchParams;
 const pricing=await getStudioSettings();
 const returning=p?.paid==='1';
 const paid=returning?await paidStudioStoreCheckout(getStripe(),p?.session_id,'studio_pass'):null;
 return <main className="marketingSite storePage"><header style={{padding:'30px 6%'}}><Link href="/booking">← Back to booking</Link></header><section className="storeHero"><div className="container storeHeroGrid"><div><p className="eyebrow">SILKCRAYON / STUDIO PASSES</p><h1>Make time for the music.</h1><p className="lede">Build your own 30-day studio pass. Buy 4–8 recording hours today, then book your sessions when you're ready. Your engineer is included.</p></div><div className="storeImage"><img src="/images/vault.webp" alt="Silkcrayon recording studio"/></div></div></section><section className="section"><div className="container">
 {returning?<div className="storeSuccess"><p className="eyebrow">{paid?'Pass purchased':'Checking payment'}</p><h2>{paid?`Your ${paid.hours}-hour pass is confirmed.`:'We haven’t verified the payment yet.'}</h2><p>{paid?'Book using your prepaid hours below. Sign in with the email address used to buy your pass; no additional payment is needed. Sessions must take place within 30 days of purchase.':'If you completed checkout, check your confirmation email or refresh this page shortly. Please don’t pay again until you’ve checked.'}</p><Link className="button primary" href={paid?"/account/book":"/account"}>{paid?"Book with my prepaid hours →":"Open My Studio →"}</Link></div>:<StudioHoursStore pass pricingNow={Date.now()} hourlyPrice={pricing.studioHourlyPricePence/100}/>}
 </div></section></main>
}

