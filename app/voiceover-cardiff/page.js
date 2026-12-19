import SeoServicePage from "../../components/SeoServicePage";
import { publicMetadata } from "../../lib/publicMetadata";
import { voiceoverRate } from "../../lib/publicRates";
import { voiceUrl } from "../../lib/studioDirectory";

export const metadata = publicMetadata(
  "/voiceover-cardiff", "Voiceover Recording in Cardiff",
  "Record a script or audiobook with an engineer for " + voiceoverRate + " an hour. WAV files are included. Ask for a separate quote for editing or mastering."
);

export default function Voiceover() {
  return <SeoServicePage
    canonicalPath="/voiceover-cardiff"
    serviceName="Voiceover and narration recording"
    serviceDescription={metadata.description}
    eyebrow="Voiceover · Cardiff Bay"
    title="Your script."
    accent="Your voice."
    intro="Record narration, an audiobook or a short voiceover in our private booth at Portland House. Bring your script and a note on how it should sound. Your engineer will take care of the recording."
    proof={[voiceoverRate + " an hour", "Engineer included", "WAV files", "Private booth"]}
    image="/images/booth.webp" imageAlt="The recording booth at Silkcrayon Studios"
    ctaHref={voiceUrl} cta="Book voiceover"
    guide={{
      title: "What should I bring?",
      intro: "A little preparation leaves more room for second takes.",
      closingTitle: "Ready for a read-through?",
      closingCopy: "Choose your time or talk to the studio first if you’re planning a longer project."
    }}
    points={[
      {title: "A marked-up script", copy: "Mark any pauses, emphasis and tricky names. A pronunciation guide helps if you’re reading specialist terms."},
      {title: "A reference", copy: "A short clip can help us hear the pace, tone and energy you have in mind."},
      {title: "Delivery notes", copy: "Bring any file or timing requirements from your producer. Ask us before booking if you need a particular format."}
    ]}
    faqs={[
      {q: "What does the hourly rate cover?", a: voiceoverRate + " an hour includes the booth, your engineer and the recorded WAV files. Editing and mastering are quoted separately."},
      {q: "How long should I book?", a: "Read your script aloud and time it. Allow extra time for setup, retakes and listening back. For a book, send the word count, a sample and your deadline so we can help plan the sessions."},
      {q: "Can you edit the recording?", a: "Tell us if you need alternate takes combined, mistakes removed or the files mastered. We’ll agree on the scope and cost separately."}
    ]}
    related={[
      {title:"Plan an audiobook", href:"/enquire?type=audiobook-voiceover", copy:"Tell us about the script →"},
      {title:"Studio prices", href:"/services", copy:"Compare options →"},
      {title:"Getting here", href:"/getting-here", copy:"Find the entrance →"}
    ]}
  />;
}
