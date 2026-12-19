import { publicMetadata } from "../../lib/publicMetadata";
import LegalPage,{Section} from "../../components/LegalPage";
export const metadata = publicMetadata(
  "/faq",
  "Your First Recording Session",
  "Find out what to bring, how much time to book, who can join you and how rescheduling works at our Cardiff Bay recording studio."
);
const qs=[
["Where is the studio?","Silkcrayon Studio is at 113–116 Portland House, Bute Street, Cardiff CF10 5EQ, in Cardiff Bay. Your reminder email includes arrival information."],
["What should I bring?","Bring your lyrics, references and any instrumental files you need. Having WAV files or download links ready before the session helps you spend more of your time creating."],
["Does studio recording include mixing and mastering?","Yes. Your hourly studio recording booking includes an engineer, mixing and mastering during your booked time. Allow time for both recording and finishing. Additional work after the session is quoted separately."],
["Is an engineer included?","Yes. Studio Recording sessions include an engineer for the booked studio time unless a service is explicitly described otherwise."],
["Can bands and instrumentalists record here?","Yes — we welcome music projects beyond vocals. Please contact us before booking to discuss your band size, instruments, and live recording setup so we can confirm what the studio can accommodate."],
["Can I bring friends?","Yes — up to four guests. Please keep the room comfortable and workable for the engineer and artist."],
["Can under-16s attend?","Yes, but anyone under 16 must attend with a responsible adult."],
["What happens if I am late?","Your booking still finishes at the original end time, so arriving late reduces the recording time available."],
["Can I reschedule?","You get one free reschedule when requested more than 48 hours before the session. Requests 24–48 hours before receive studio credit rather than a cash refund. Under 24 hours is non-refundable."],
["What happens if I miss my session?","A no-show forfeits the full booking value or studio credits used for the booking."],
["What is Studio Finish?","Studio Finish is additional post-session work to get your track closer to release-ready. It can include editing, tuning, vocal cleanup, production tweaks, balance, effects, mix preparation or mastering. Pricing depends on what the track actually needs: a small fix may only be £25–£30, while more involved finishing work costs more. We’ll confirm the scope and price with you before we start."],
["How long do you keep my files?","We retain studio project/session files for up to 12 months after the session. Artists should always keep their own copies of masters, stems and important files."],
["What music can I record?","Silkcrayon has a strict No Harmful Music Policy. We do not facilitate material that glorifies real-world violence, targeted threats, hate or dehumanisation, sexual exploitation, or harassment."],
["Can I smoke or vape in the studio?","No. Smoking, vaping, cannabis and illegal drugs are not permitted on the premises."],
["I have access requirements — what should I do?","Contact info@silkcrayon.com before booking or before your visit and we will explain the current access arrangements and work with you where reasonably possible."],
];
export default function FAQ(){return <LegalPage eyebrow="Before your session" title="Studio FAQ" intro="The useful stuff — what to bring, how bookings work and what to expect when you arrive."><div className="faqList">{qs.map(([q,a])=><details key={q}><summary>{q}<span>+</span></summary><p>{a}</p></details>)}</div></LegalPage>}
