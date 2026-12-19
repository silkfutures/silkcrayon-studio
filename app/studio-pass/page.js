import Link from 'next/link';
import StudioHoursStore from '../../components/StudioHoursStore';
import {getStudioSettings} from '../../lib/studioSettings';
import {getStripe} from '../../lib/stripe';
import {paidStudioStoreCheckout} from '../../lib/studioGift';
export const dynamic='force-dynamic';
export const metadata={title:'Studio Pass | Silkcrayon',robots:{index:false,follow:false}};
export default async function Page({searchParams}){
  const p=await searchParams;
  if(p?.paid==='1'){
    const paid=await paidStudioStoreCheckout(getStripe(),p?.session_id,'studio_pass');
    return <main className="marketingSite storePage">
      <header style={{padding:'30px 6%'}}><Link href="/">← Silkcrayon</Link></header>
      <section className="container storeSuccess">
        <p className="eyebrow">{paid?'Pass purchased':'Checking payment'}</p>
        <h2>{paid?`Your ${paid.hours}-hour pass is confirmed.`:'We haven’t verified the payment yet.'}</h2>
        <p>{paid?'Choose your date and time below. Sign in with your checkout email and book with your hours. Your sessions must take place within 30 days of purchase.':'If you completed checkout, check your confirmation email or refresh this page shortly. Please don’t pay again.'}</p>
        <div className="actions">
          <Link className="button primary" href="/account/book">{paid?'Book with my hours →':'Check my hours →'}</Link>
          <Link className="button outline" href="/account">My Studio</Link>
        </div>
      </section>
    </main>;
  }
  const pricing=await getStudioSettings();
  return <main className="marketingSite storePage">
    <header style={{padding:'30px 6%'}}><Link href="/booking">← Back to booking</Link></header>
    <section className="storeHero"><div className="container storeHeroGrid"><div>
      <p className="eyebrow">SILKCRAYON / STUDIO PASSES</p><h1>Make time for the music.</h1>
      <p className="lede">Build your own 30-day studio pass. Buy 4–8 recording hours today, then book your sessions when you're ready. Your engineer is included.</p>
      <Link className="button outline" href="/account/book">Already paid? Book with your hours →</Link>
    </div><div className="storeImage"><img src="/images/vault.webp" alt="Silkcrayon recording studio"/></div></div></section>
    <section className="section"><div className="container">
      <StudioHoursStore pass pricingNow={Date.now()} hourlyPrice={pricing.studioHourlyPricePence/100}/>
    </div></section>
  </main>;
}
