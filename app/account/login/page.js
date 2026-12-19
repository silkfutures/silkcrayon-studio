import FormProtection from '../../../components/FormProtection';
import Link from 'next/link';

export const dynamic='force-dynamic';
export default async function AccountLogin({searchParams}){
  const sp=await searchParams;
  const booking=sp?.next==='book'||sp?.next==='/account/book';
  return <main className="customerPortal auth"><section className="portalLogin">
    <Link href="/" className="backLink">← Silkcrayon</Link>
    <p className="eyebrow">Artist portal</p>
    <h1>{booking?'Book with your hours.':'Your studio.'}</h1>
    <p className="portalLead">{booking
      ? 'Use the email address you used for your hours. We’ll email a secure link to the calendar so you can book without paying again.'
      : 'Access your bookings, studio-hour balance and packages. We’ll email you a secure sign-in link.'}</p>
    {sp?.sent==='1' && <div className="portalNotice success" role="status">
      <b>Check your inbox.</b><span>If this email matches a Silkcrayon account, your link is on its way. Open the newest link within 30 minutes. Check your junk folder too.</span>
    </div>}
    {sp?.invalid==='1' && <div className="portalNotice" role="alert"><b>That sign-in link has expired or already been used.</b><span>Request a fresh link below.</span></div>}
    {sp?.error==='1' && <div className="portalNotice" role="alert"><b>We couldn’t complete that sign-in.</b><span>Request a fresh link below. If it happens again, <Link href="/contact">contact the studio</Link>.</span></div>}
    {sp?.busy==='1' && <div className="portalNotice" role="alert"><b>Too many attempts.</b><span>Check for a recent sign-in email or try again later. If you need help, <Link href="/contact">contact the studio</Link>.</span></div>}
    <form className="portalLoginForm" action="/api/customer/access" method="post">
      {booking && <input type="hidden" name="next" value="/account/book"/>}
      <label className="field"><span>Email address</span><input type="email" name="email" placeholder="you@email.com" required autoComplete="email"/></label>
      <FormProtection submitLabel="Email me a sign-in link →"/>
    </form>
    <p className="tiny muted">Use the email on your booking or hour pack confirmation.</p>
  </section></main>;
}
