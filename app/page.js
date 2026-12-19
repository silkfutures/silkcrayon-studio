import Image from "next/image";
import Link from "next/link";
import { publicMetadata, SITE_URL } from "../lib/publicMetadata";
import { getLivePromotions, publicPromotion } from "../lib/promotions";
import { getStudioSettings } from "../lib/studioSettings";
import { recordingOfferActive, standardStudioHourlyPence } from "../lib/recordingOffer";
import { formatGBP } from "../lib/services";
import { recordingUrl, studioDirectory } from "../lib/studioDirectory";
import { STUDIO_PHONE } from "../lib/studioContact";
import SiteHeader from "../components/SiteHeader";
import SiteFooter from "../components/SiteFooter";
import MeetEngineers from "../components/MeetEngineers";
import GoogleConsent from "../components/GoogleConsent";
import StudioPlaylist from "../components/StudioPlaylist";
import "./home-booking.css";
import styles from "./first-session.module.css";

export const dynamic = "force-dynamic";
export const metadata = publicMetadata("/", "Recording Studio in Cardiff Bay",
  "Record in a 1926 bank vault at Portland House. Sessions start at £50 an hour with an engineer. Hear the work and check available times.");

const business = {
  "@context": "https://schema.org", "@type": "LocalBusiness", "@id": SITE_URL + "/#studio",
  name: "Silkcrayon Studios", url: SITE_URL, image: SITE_URL + "/images/wide.webp",
  description: metadata.description, priceRange: "££", telephone: STUDIO_PHONE,
  address: { "@type": "PostalAddress", streetAddress: process.env.STUDIO_STREET_ADDRESS || "113–116 Portland House, Bute Street",
    addressLocality: process.env.STUDIO_LOCALITY || "Cardiff", postalCode: process.env.STUDIO_POSTCODE || "CF10 5EQ", addressCountry: "GB" },
  sameAs: ["https://instagram.com/silkcrayon", process.env.GOOGLE_BUSINESS_URL].filter(Boolean)
};

export default async function Home() {
  const [promotions, pricing] = await Promise.all([getLivePromotions(), getStudioSettings()]);
  const promo = publicPromotion(promotions.find(p => p.show_on_homepage));
  const { featured } = studioDirectory(pricing);
  const rate = formatGBP(standardStudioHourlyPence(pricing.studioHourlyPricePence));
  const christmas = Date.now() < Date.parse("2026-12-26T00:00:00Z");
  return <main className="marketingSite homePage">
    <script type="application/ld+json" dangerouslySetInnerHTML={{__html:JSON.stringify(business).replace(/</g, "\\u003c")}}/>
    <SiteHeader/>
    <section className="recordIntro" aria-labelledby="record-title">
      <div className="recordCopy">
        <p className="eyebrow">Recording studio · Cardiff Bay</p>
        <h1 id="record-title">Record in Cardiff Bay’s <span>1926 bank vault.</span></h1>
        <p className="recordLead">Bring your beat, a demo or your instrument. Your engineer will help you try a few takes, listen back and pick the one that sounds like you.</p>
        <p className="recordRate"><strong>{rate} an hour</strong><span aria-hidden="true"> · </span>Engineer included</p>
        <div className="recordActions">
          <Link className="recordButton" href={recordingUrl}>Check recording times <span aria-hidden="true">→</span></Link>
          <a className="recordLink" href="#work">Hear the work</a>
        </div>
        <Link className="bandLink" href="/recording-studio-cardiff">Recording a band? Check your setup first →</Link>
        {!recordingOfferActive() && promo && <p><Link className="recordLink" href={"/booking?service=" + promo.serviceSlug + "&duration=" + promo.durationMinutes}>{promo.badgeText || "Studio offer"} · {promo.durationMinutes/60} hours for {formatGBP(promo.offerPricePence)} →</Link></p>}
      </div>
      <div className="recordPhoto">
        <Image src="/images/sessions/vocal-recording.jpg" alt="Artist in headphones recording at the microphone in Silkcrayon’s booth"
          fill preload sizes="(max-width: 760px) 100vw, (min-width: 1550px) 715px, 46vw" />
      </div>
    </section>
    <GoogleConsent home/>
    <div className="artistNote">
      <figure className="container">
        <blockquote>“Nathan is very knowledgeable and knows how to bring people along with encouragement.”</blockquote>
        <figcaption>J B · <a className="recordLink" href="https://www.google.com/maps/search/?api=1&query=Silkcrayon+Studio+Cardiff" rel="noreferrer" target="_blank">Google reviews ↗</a></figcaption>
      </figure>
    </div>

    <section id="services" className="recordSection container" aria-labelledby="sessions-heading">
      <p className="eyebrow">Services &amp; prices</p>
      <h2 id="sessions-heading">What are you making?</h2>
      <div className="recordOptions">{featured.map(item =>
        <article key={item.title}>
          <h3>{item.title}</h3><p>{item.short}</p><strong>{item.rate}</strong>
          <Link className="recordLink" href={item.href}>{item.action} →</Link>
        </article>)}</div>
      <div className="recordExtras">
        <Link href="/services">See all services &amp; prices →</Link>
        <Link href="/booking?mode=pass">Compare hour passes →</Link>
        <Link href="/booking?mode=gift">{christmas ? "Give studio time this Christmas" : "Give studio time"} →</Link>
      </div>
    </section>

    <section id="work" className="recordSection studioFeature" aria-labelledby="listen-title">
      <div className="container studioPair">
        <div><p className="eyebrow">Made at Silkcrayon</p>
          <h2 id="listen-title">Hear what we made here.</h2>
          <p>Listen to music recorded and developed in the vault. If a track catches your ear, bring it to your session and tell us what you like about it.</p>
          <a className="recordLink" href="#engineers">Meet the engineers →</a>
        </div>
        <StudioPlaylist/>
      </div>
    </section>

    <section id="space" className="recordSection container studioPair" aria-labelledby="about-title">
      <Image className="recordRoom" src="/images/hero.webp" alt="The control desk and listening sofa inside the vault at Portland House" width={2048} height={1365} sizes="(max-width: 760px) 100vw, (min-width: 1300px) 550px, 46vw"/>
      <div><p className="eyebrow">About Silkcrayon · Est. 2020</p>
        <h2 id="about-title">Come in. Play us something.</h2>
        <p>Step inside the 1926 bank vault at Portland House in Cardiff Bay and you’ll find a vocal booth, a Neumann U87 and a sofa for listening back. Nathan Misra, Billy Tucker and Benny Flowz are the engineers you’ll meet here.</p>
        <p>We start by listening. Play us a voice note, show us where the chorus changes or tell us what felt off in the last take. We’ll set up the room, get the headphones right and work through it with you. You decide what stays.</p>
        <Link className="recordLink" href="/getting-here">Find the studio entrance →</Link>
      </div>
    </section>

    <section id="first-session" className={styles.section} aria-labelledby="first-session-heading">
      <div className={`container ${styles.grid}`}>
        <div>
          <p className="eyebrow">New to the studio?</p>
          <h2 id="first-session-heading">Your first session.</h2>
          <p className={styles.lede}>You don’t need to have done this before. If you’re unsure how long to book, tell us what you’re working on.</p>
          <div className={styles.actions}><Link className="recordButton" href="/enquire?call=1">Request a call →</Link><Link className="recordLink" href={recordingUrl}>Check recording times</Link></div>
        </div>
        <div className={styles.questions}>
          <details className={styles.answer} open><summary>Bring what you’ve got.</summary><p>Lyrics on your phone, a backing track or a rough demo are all useful. Bringing a band or live instruments? Tell us about your setup before booking.</p></details>
          <details className={styles.answer}><summary>Find the take together.</summary><p>We’ll agree on a goal, get you comfortable in the booth and listen back between takes. Want to try that last line another way? Let’s hear it.</p></details>
          <details className={styles.answer}><summary>Leave knowing what’s next.</summary><p>Save time for a listen at the end. We can mix and master within your booked hours. If the track needs more work, we’ll quote for it separately.</p></details>
        </div>
      </div>
    </section>
    <MeetEngineers/>
    <section className="recordSection container studioPair" aria-labelledby="community-title">
      <div><p className="eyebrow">Community</p><h2 id="community-title">Make music together.</h2>
        <p>Meet other Cardiff artists and producers. Join the interest list for a small-group Silk Session or a producer meetup.</p>
        <Link className="recordLink" href="/community">Explore the community →</Link>
      </div>
      <Image className="recordRoom" src="/images/sessions/studio-session.jpg" width={1800} height={1200} sizes="(max-width: 760px) 100vw, (min-width: 1300px) 550px, 46vw" alt="Artists listening back together at the studio desk"/>
    </section>
    <section className="recordSection studioFeature recordClose">
      <div className="container"><h2>Ready to record?</h2>
        <div className="recordActions"><Link className="recordButton" href={recordingUrl}>Check recording times →</Link><Link href="/enquire" className="recordLink">Ask the studio</Link></div>
      </div>
    </section>
    <SiteFooter/>
    <Link href={recordingUrl} className="mobileBookBar">Book a session</Link>
  </main>;
}
