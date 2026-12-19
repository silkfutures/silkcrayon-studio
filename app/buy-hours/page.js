import { publicMetadata } from "../../lib/publicMetadata";
import {paidStudioStoreCheckout} from '../../lib/studioGift';
import {getStripe} from '../../lib/stripe';
import SiteHeader from "../../components/SiteHeader";import StudioHoursStore from "../../components/StudioHoursStore";import Link from "next/link";
import {getStudioSettings} from "../../lib/studioSettings";
export const metadata = publicMetadata(
  "/buy-hours",
  "Prepaid Recording Credit in Cardiff",
  "Prepay three to ten studio hours at the standard rate. Compare studio credit with the discounted 30-day pass before buying."
);
export default async function Page({searchParams}){const p=await searchParams;const pricing=await getStudioSettings();
if(p?.paid==='1'){
 const paid=await paidStudioStoreCheckout(getStripe(),p?.session_id,'hours');
 return <main className="marketingSite storePage"><header style={{padding:'30px 6%'}}><Link href="/">← Silkcrayon</Link></header>
   <section className="container storeSuccess">
     <p className="eyebrow">{paid?'Payment complete':'Checking payment'}</p>
     <h2>{paid?`${paid.hours} studio hours purchased.`:'We haven’t verified the payment yet.'}</h2>
     <p>{paid?'Sign in with the email you used at checkout to choose your recording date and time.':'Please check your confirmation email or refresh in a moment before paying again.'}</p>
     <div className="actions"><Link className="button primary" href="/account/book">{paid?'Book with my hours →':'Check my hours →'}</Link><Link className="button outline" href="/account">My Studio</Link></div>
   </section>
 </main>;
}
return <main className="marketingSite storePage"><SiteHeader/><section className="storeHero"><div className="container storeHeroGrid"><div><p className="eyebrow">Studio credit</p><h1>Prepay your studio time.</h1><p className="lede">Prepay 3–10 hours at the standard rate and use your balance across future bookings.</p><p>Recording within 30 days? <Link className="recordLink" style={{color:"var(--accent)",textDecoration:"underline"}} href="/booking?mode=pass">Compare discounted passes first →</Link></p><Link className="button outline" href="/account/book">Already paid? Book with your hours →</Link></div><div className="storeImage"><img src="/images/vault.webp" alt="Silkcrayon recording studio Cardiff"/></div></div></section><section className="section"><div className="container"><StudioHoursStore hourlyPrice={pricing.studioHourlyPricePence/100} relaunchPrice={pricing.relaunchOfferPricePence/100}/><p className="storeFine">Hour packs are prepaid studio credit. No session date is required at purchase. Credit can be split across future bookings. Standard booking, cancellation and studio policies apply when hours are used.</p></div></section></main>}
