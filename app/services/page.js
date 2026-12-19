import { publicMetadata } from "../../lib/publicMetadata";
import Link from "next/link";
import SiteFooter from "../../components/SiteFooter";
import SiteHeader from "../../components/SiteHeader";
import { getStudioSettings } from "../../lib/studioSettings";
import {studioDirectory} from "../../lib/studioDirectory";
import Image from "next/image";
import styles from "./services.module.css";

export const dynamic = "force-dynamic";
export const metadata = publicMetadata(
  "/services",
  "Cardiff Studio Services & Prices",
  "Compare recording, dry hire and voiceover rates. See what’s included, choose a studio pass or request a quote for production and mixing."
);

export default async function Services() {
  const pricing = await getStudioSettings();
  const { sessions, projects, studioTime } = studioDirectory(pricing);
  return <main className="marketingSite"><SiteHeader/>
    <div className={`container ${styles.directory}`}>
      <header className={styles.intro}>
        <div>
          <p className="eyebrow">Silkcrayon Studios · Cardiff Bay</p>
          <h1>Services &amp; prices</h1>
          <p>Choose a session if you know how much time you need. Already recorded something? Send us a rough mix. If you’re starting with a demo, tell us what you’d like to make.</p>
        </div>
        <Image className={styles.vault} width={2048} height={1365} preload sizes="(max-width: 700px) 100vw, 390px" src="/images/vault.webp" alt="Inside Silkcrayon’s vault studio in Cardiff Bay"/>
      </header>
      <nav aria-label="Service categories" className={styles.jump}>
        <a href="#sessions">Studio sessions</a><a href="#projects">Project work</a><a href="#studio-time">Passes &amp; gifts</a>
      </nav>
      {[["sessions", "Studio sessions", sessions], ["projects", "Project work", projects], ["studio-time", "Passes & gifts", studioTime]].map(([id,heading,rows]) =>
        <section key={id} id={id}><h2>{heading}</h2>
          {rows.map(item =>
            <article className={styles.row} key={item.title}>
              <div><h3>{item.title}</h3><p>{item.description}</p>
                {item.detail && <Link className={styles.more} href={item.detail}>{item.more} →</Link>}
              </div>
              <div className={styles.action}><strong>{item.rate}</strong><Link href={item.href}>{item.action} →</Link></div>
            </article>)}
        </section>)}
      <p className={styles.help}>Making an EP, album or funded project? <Link href="/plan-a-project">Plan a project</Link>.</p>
      <p>Need help choosing? <Link href="/enquire?call=1">Request a call</Link>.</p>
    </div><SiteFooter/></main>;
}
