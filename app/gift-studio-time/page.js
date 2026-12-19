import { publicMetadata } from "../../lib/publicMetadata";
import { SERVICES, formatGBP } from "../../lib/services";
import SiteHeader from "../../components/SiteHeader";
import StudioHoursStore from "../../components/StudioHoursStore";
import Link from "next/link";
import {getStudioSettings} from "../../lib/studioSettings";
import {getStripe} from "../../lib/stripe";
import {paidStudioStoreCheckout} from "../../lib/studioGift";
export const dynamic="force-dynamic";
export const metadata = publicMetadata(
  "/gift-studio-time",
  "Studio Gift Vouchers in Cardiff",
  `Give studio time in Cardiff Bay from ${formatGBP(SERVICES["vocal-recording"].hourlyPence)}. We’ll email the card to you or the recipient. They choose when to record.`
);
export default async function Page({searchParams}){
 const p=await searchParams;
 const pricing=await getStudioSettings();
 const returning=p?.paid==="1";
 const paid=returning?await paidStudioStoreCheckout(getStripe(),p?.session_id,"gift"):null;
 return <main className="marketingSite storePage"><SiteHeader/><section className="storeHero"><div className="container storeHeroGrid"><div><p className="eyebrow">Studio gift cards</p><h1>Give them somewhere to create.</h1><p className="lede">Give 1–8 hours of recording with an engineer. Choose their hours now and let them book the date later. Send the gift card to them or keep it a surprise.</p></div><div className="storeImage"><img src="/images/booth.webp" alt="Gift recording studio time in Cardiff"/></div></div></section><section className="section"><div className="container">
 {returning?<div className="storeSuccess"><p className="eyebrow">{paid?"Gift purchased":"Checking payment"}</p><h2>{paid?`Your ${paid.hours}-hour Silkcrayon gift is confirmed.`:"We haven’t verified the payment yet."}</h2><p>{paid?(paid.delivery==="buyer"?"Your gift card will be emailed to you to forward or print when you’re ready. The recipient’s hours are credited to their My Studio account without emailing them.":"Your gift card will be emailed to the recipient with instructions to book their own session in My Studio."):"If you completed checkout, check your confirmation email or refresh this page shortly. Please don’t pay again until you've checked."}</p><div className="actions"><Link className="button primary" href="/">Back to Silkcrayon →</Link>{paid&&<Link className="button outline" href="/booking?mode=gift">Buy another gift</Link>}</div></div>:<><StudioHoursStore gift hourlyPrice={pricing.studioHourlyPricePence/100}/><p className="storeFine">Studio hours are valued at £{(pricing.studioHourlyPricePence/100).toFixed(pricing.studioHourlyPricePence%100?2:0)} per hour. A session date is not required at purchase. Standard booking, cancellation and studio policies apply when the hours are used.</p></>}
 </div></section><section className="section storeCrossSell"><div className="container"><p className="eyebrow">For a young creator</p><h2>Creativity can become a place to grow.</h2><p>Silkcrayon is also connected to Silkfutures, our youth-development work using music, mentoring and creative expression to help young people build confidence, skills and direction.</p><Link className="textLink" href="/young-creators">Learn about young creators →</Link></div></section></main>
}
