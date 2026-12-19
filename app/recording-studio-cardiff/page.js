import SeoServicePage from "../../components/SeoServicePage";
import { publicMetadata } from "../../lib/publicMetadata";
import { recordingRateLabel } from "../../lib/publicRates";
import { getStudioSettings } from "../../lib/studioSettings";

export const dynamic = "force-dynamic";
export const metadata = publicMetadata(
  "/recording-studio-cardiff",
  "Band & Instrument Recording in Cardiff",
  "Bringing guitars, keys or a full band? Tell us your line-up and how you want to record. We’ll check the room setup before you book."
);

export default async function BandRecording() {
  const pricing = await getStudioSettings();
  const rate = recordingRateLabel(pricing.studioHourlyPricePence);

  return (
    <SeoServicePage
      serviceName="Band and instrument recording"
      serviceDescription={metadata.description}
      canonicalPath="/recording-studio-cardiff"
      eyebrow="Band & instrument recording · Cardiff Bay"
      title="Who’s playing"
      accent="what?"
      intro="You might want to play together, or build the song one part at a time. Tell us who’s coming and what you’re bringing. We’ll check what fits in the vault before you book."
      proof={[rate, "Engineer included", "Cardiff Bay"]}
      ctaHref="/enquire"
      cta="Check my setup"
      image="/images/wide.webp"
      imageAlt="The recording room at Silkcrayon Studios in Cardiff Bay"
      guide={{
        title: "Three things to tell us.",
        intro: "A few lines will do. Add a link to a rehearsal recording if it helps us hear what you’re aiming for.",
        closingTitle: "Let’s plan your session.",
        closingCopy: "Send us the line-up and a rough idea of what you want to record. We’ll check the setup and help you decide how much time to book."
      }}
      points={[
        { title: "Who’s in the room?", copy: "List the players and what each person sings or plays. If you play more than one part, say which ones you’ll record separately." },
        { title: "What’s coming with you?", copy: "Tell us about guitars, keys, amps, drums and any backing tracks. Flag anything you need us to supply so we can check it first." },
        { title: "How do you want to play?", copy: "Tell us which parts need to happen together and which can wait. Include the number of songs and whether you want a demo or a finished mix." }
      ]}
      storyTitle="What a trio might send."
      story={[
        "“There are three of us. I sing and play acoustic guitar. The others play keys and bass. We’ve got one song and want to keep the slight pause before the last chorus. Can we play that part together?”",
        "That pause gives us a starting point. We could record a guide take to capture the timing, then layer the bass and keys around it. If playing live together matters more, we’ll check the space and inputs with you first."
      ]}
      storyImage="/images/workstation.webp"
      storyImageAlt="The studio desk and monitors for listening back to takes"
      faqs={[
        { q: "Can we record the whole band live?", a: "It depends on the line-up and the equipment. Tell us what needs to play at the same time, especially if you’re bringing a drum kit or amps. Wait for us to confirm the setup before booking." },
        { q: "Can I come on my own to add an instrument?", a: "Yes. Tell us which instrument you’re bringing and what you’re recording over. A rough mix and the tempo, if you know it, will help us plan the session." },
        { q: "How much does a session cost?", a: `Studio recording is ${rate} with an engineer. Allow time for setup and listening back. We can mix and master during your booked time and quote for any work afterwards.` }
      ]}
      related={[
        { kicker: "Vocals", title: "Record a vocal", copy: "See the booth and microphone →", href: "/vocal-recording-cardiff" },
        { kicker: "Production", title: "Develop an arrangement", copy: "Bring us your demo →", href: "/music-production-cardiff" },
        { kicker: "Larger projects", title: "Plan an EP or album", copy: "Talk through dates and budget →", href: "/plan-a-project" }
      ]}
    />
  );
}
