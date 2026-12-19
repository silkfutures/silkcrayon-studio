import Image, { getImageProps } from "next/image";
import Link from "next/link";
import { publicMetadata, SITE_URL } from "../lib/publicMetadata";
import { getLivePromotions, publicPromotion } from "../lib/promotions";
import { getStudioSettings } from "../lib/studioSettings";
import { recordingOfferActive, standardStudioHourlyPence } from "../lib/recordingOffer";
import { formatGBP } from "../lib/services";
import { recordingUrl, studioDirectory } from "../lib/studioDirectory";
import { STUDIO_PHONE } from "../lib/studioContact";
import GoogleReviewProof from "../components/GoogleReviewProof";
import Reveal from "../components/Reveal";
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

// The two photographs swap places on phones. Match the preload to the active source.
const phoneMedia = "(max-width: 700px)";
const deskPhoto = "/images/sessions/artist-at-the-desk.webp";
const portrait = "/images/sessions/artist-writing.webp";
const phoneHero = getImageProps({src: portrait, width: 1024, height: 1536, alt: "", sizes: "100vw"}).props;
const phoneGallery = getImageProps({src: deskPhoto, width: 1536, height: 1024, alt: "", sizes: "95vw"}).props;

export default async function Home() {
  const [promotions, pricing] = await Promise.all([getLivePromotions(), getStudioSettings()]);
  const promo = publicPromotion(promotions.find(p => p.show_on_homepage));
  const { featured } = studioDirectory(pricing);
  const rate = formatGBP(standardStudioHourlyPence(pricing.studioHourlyPricePence));
  const christmas = Date.now() < Date.parse("2026-12-26T00:00:00Z");
  return <main className="marketingSite homePage">
    <script type="application/ld+json" dangerouslySetInnerHTML={{__html:JSON.stringify(business).replace(/</g, "\\u003c")}}/>
    <link rel="preload" as="image" media={phoneMedia} imageSrcSet={phoneHero.srcSet} imageSizes={phoneHero.sizes} fetchPriority="high"/>
    <link rel="preload" as="image" media="(min-width: 701px)" href={deskPhoto} fetchPriority="high"/>
    <SiteHeader/>
    <section className="hero heroV12 recordIntro" aria-labelledby="record-title">
      <picture className="studioHeroPhoto">
        <source media={phoneMedia} srcSet={phoneHero.srcSet} sizes={phoneHero.sizes} width="1024" height="1536"/>
        <img src={deskPhoto} width="1536" height="1024" fetchPriority="high" loading="eager" alt="Artist at the studio desk beneath the turquoise neon sign in Silkcrayon’s vault"/>
      </picture>
      <div className="heroShade"/>
      <div className="container heroContent">
        <p className="eyebrow heroEyebrow">Cardiff Bay · Est. 2020</p>
        <h1 id="record-title">A Studio For <br className="phoneBreak"/>Artists<br/>Who Want To <span>Go Further.</span></h1>
        <p className="lede">Record with an engineer inside a hidden 1926 bank vault in Cardiff Bay. Bring your beat, your instrument or the beginnings of a song.</p>
        <div className="heroBooking">
          <p className="sessionRate"><strong>{rate} an hour</strong> · Engineer included</p>
          <Link className="button primary" href={recordingUrl}>Book a session <span aria-hidden="true">→</span></Link>
          <div className="studioHeroLinks">
            <a href="#work">Hear the work</a>
            <Link href="/booking?mode=gift">{christmas ? "Christmas gift cards" : "Give studio time"} →</Link>
          </div>
        </div>
        {!recordingOfferActive() && promo && <p className="homeOffer"><Link href={"/booking?service=" + promo.serviceSlug + "&duration=" + promo.durationMinutes}>{promo.badgeText || "Studio offer"} · {promo.durationMinutes/60} hours for {formatGBP(promo.offerPricePence)} →</Link></p>}
      </div>
      <a className="scrollCue" href="#space"><span>Scroll</span><i/></a>
    </section>
    <GoogleConsent home/>

    <section id="space" className="section spaceV12"><div className="container spaceGrid">
      <Reveal className="spaceVisual"><div className="imageStack">
        <Image className="spaceMain" src="/images/vault.webp" width={1040} height={1092} sizes="(max-width:980px) 90vw, (max-width:1340px) 44vw, 580px" alt="Warm light inside Silkcrayon’s bank vault studio"/>
        <Image className="spaceDetail" src="/images/neon.webp" width={410} height={500} sizes="(max-width:980px) 38vw, 270px" alt="The neon wall at Silkcrayon"/>
      </div></Reveal>
      <Reveal><div className="copyBlock"><p className="eyebrow">The Space</p>
        <h2>Hidden in a <span>1926</span><br/>bank vault.</h2>
        <p>Step inside Portland House in Cardiff Bay and you’ll find a vocal booth, a Neumann U87 and a sofa for listening back.</p>
        <p>We start by listening. Play us a voice note, show us where the chorus changes or tell us what felt off in the last take. We’ll get the headphones right and work through it with you. You decide what stays.</p>
        <div className="spaceFacts"><span>Neumann U87</span><span>Adam monitoring</span><span>Private vocal booth</span><span>Cardiff Bay</span></div>
        <Link className="textLink" href="/getting-here">Find us in Cardiff Bay →</Link>
      </div></Reveal>
    </div></section>

    <section className="section sessionGallerySection"><div className="container">
      <div className="sectionHeading"><div><p className="eyebrow">Inside the session</p><h2>Ideas become music.</h2></div></div>
      <div className="sessionGallery">
        <picture className="sessionPortrait">
          <source media={phoneMedia} srcSet={phoneGallery.srcSet} sizes={phoneGallery.sizes} width="1536" height="1024"/>
          <img src={portrait} alt="An artist working on a song at the Silkcrayon desk" width="1024" height="1536" loading="lazy" decoding="async"/>
        </picture>
        <Image src="/images/sessions/vocal-recording.jpg" alt="Artist in headphones recording at the microphone" width={1800} height={1200} sizes="(max-width:700px) 95vw, (max-width:1250px) 62vw, 770px"/>
        <Image src="/images/sessions/studio-session.jpg" alt="Artists gathered around the studio workstation" width={1800} height={1200} sizes="(max-width:700px) 95vw, (max-width:1250px) 62vw, 770px"/>
      </div>
    </div></section>

    <GoogleReviewProof/>
    <section id="services" className="section servicesV12"><div className="container">
      <div className="sectionHeading serviceHeading"><div><p className="eyebrow">Services &amp; prices</p><h2>Come in with an idea.<br/>Leave with a record.</h2></div>
        <p>Bringing a band or live instruments? <Link href="/recording-studio-cardiff" className="textLink">Check your setup with us →</Link></p>
      </div>
      <div className="serviceList">{featured.map((item,i)=>
        <article className="serviceRow" key={item.title}>
          <span className="serviceNumber">0{i+1}</span>
          <div><h3>{item.title}</h3><p>{item.short}</p></div>
          <div className="homeServiceFooter"><div className="homeServicePrice"><strong>{item.rate}</strong></div><Link href={item.href}>{item.action} →</Link></div>
        </article>
      )}</div>
      <div className="serviceCta">
        <Link className="textLink" href="/services">See all services &amp; prices →</Link>
        <Link className="textLink" href="/booking?mode=pass">Compare hour passes →</Link>
        <Link className="textLink" href="/enquire?call=1">Request a call →</Link>
      </div>
    </div></section>

    <section id="first-session" className={styles.section} aria-labelledby="first-session-heading">
      <div className={`container ${styles.grid}`}>
        <div>
          <p className="eyebrow">New to the studio?</p>
          <h2 id="first-session-heading">Your first session.</h2>
          <p className={styles.lede}>You don’t need to have done this before. If you’re unsure how long to book, tell us what you’re working on.</p>
          <div className={styles.actions}><Link className="button primary" href="/enquire?call=1">Request a call →</Link><Link className="textLink" href={recordingUrl}>Check recording times</Link></div>
        </div>
        <div className={styles.questions}>
          <details className={styles.answer} open><summary>Bring what you’ve got.</summary><p>Lyrics on your phone, a backing track or a rough demo are all useful. Bringing a band or live instruments? Tell us about your setup before booking.</p></details>
          <details className={styles.answer}><summary>Find the take together.</summary><p>We’ll agree on a goal, get you comfortable in the booth and listen back between takes. Want to try that last line another way? Let’s hear it.</p></details>
          <details className={styles.answer}><summary>Leave knowing what’s next.</summary><p>Save time for a listen at the end. We can mix and master within your booked hours. If the track needs more work, we’ll quote for it separately.</p></details>
        </div>
      </div>
    </section>
    <MeetEngineers/>
    <section id="work" className="section workV12"><div className="container workGrid">
      <div><p className="eyebrow">Made at Silkcrayon</p><h2>Hear what we<br/>made here.</h2>
        <p className="muted">Listen to music recorded and developed in the vault. If a track catches your ear, bring it to your session and tell us what you like about it.</p>
        <a className="textLink" href="#engineers">Meet the engineers →</a></div>
      <div className="listenStack"><StudioPlaylist/><a className="instagramLink" href="https://instagram.com/silkcrayon" target="_blank" rel="noreferrer"><span>Follow the studio</span><strong>@silkcrayon ↗</strong></a></div>
    </div></section>

    <section className="section"><div className="container spaceGrid"><div><Image sizes="(max-width:980px) 94vw, (max-width:1300px) 52vw, 640px" src="/images/wide2.webp" alt="The shared creative space at Silkcrayon Studios" loading="lazy" width="1920" height="1280" style={{width:'100%',height:'auto'}}/></div><div className="copyBlock"><p className="eyebrow">Community · Since 2020</p><h2>Find your people.<br/>Make your next thing.</h2><p>Since 2020, Silkcrayon has been a community hub connecting artists, producers and creative minds. We’re making more space for those connections through small-group studio collaborations and monthly producer meetups.</p><Link className="button primary" href="/community">Explore the community <span>↗</span></Link></div></div></section>

    <section className="section finalCta"><div className="container">
      <Reveal><p className="eyebrow">Your next record starts here</p><h2>Ready when you are.</h2><p>Choose a session, pick a time and come make something worth keeping.</p><Link className="button primary large" href={recordingUrl}>Book a session <span>↗</span></Link><p className="ctaMicro">Secure online booking · Engineer included · Cardiff Bay</p></Reveal>
    </div></section>

    <SiteFooter/>
    <Link href={recordingUrl} className="mobileBookBar">Book a session <span>↗</span></Link>
  </main>
}
