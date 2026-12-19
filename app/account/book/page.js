import Link from 'next/link';
import {redirect} from 'next/navigation';
import {getCustomerContext} from '../../../lib/customerAuth';
import {getAdminDb} from '../../../lib/supabase';
import {getBookingCredit} from '../../../lib/creditBooking';
import {londonToday} from '../../../lib/time';
import CreditBookingFlow from '../../../components/CreditBookingFlow';

export const dynamic = 'force-dynamic';

export default async function BookWithHours({searchParams}) {
  const ctx = await getCustomerContext();
  if (!ctx) redirect('/account/login?next=/account/book');
  const sp = await searchParams;
  const db = getAdminDb();
  const [ledger, passes] = await Promise.all([
    db.from('credit_ledger').select('hours_delta').eq('customer_id', ctx.customer.id),
    db.from('studio_pass_purchases').select('hours_purchased,hours_spent,expires_at,expired_at').eq('customer_id', ctx.customer.id).is('expired_at', null)
  ]);
  const credit = ledger.error || passes.error ? null : getBookingCredit(ledger.data, passes.data);
  return <main className="customerPortal">
    <header className="portalTop"><Link href="/account" className="portalBrand">← MY STUDIO</Link></header>
    <section className="portalHero compact">
      <p className="eyebrow">Use studio hours</p>
      <h1>Book with your hours.</h1>
      <p>Choose a date and time. We’ll deduct the hours when you confirm your session.</p>
    </section>
    {!credit || credit.balance < 1
      ? <div className="portalNotice" role="status">
          <b>{credit ? 'You need at least one available hour to book.' : 'We couldn’t check your balance.'}</b>
          <span>If you just paid, check you used the same email at checkout and refresh in a moment. Please don’t pay again.</span>
          <a className="button outline" href="/account/book">Check balance again</a>
        </div>
      : <CreditBookingFlow credit={credit} today={londonToday()} initialHours={Number(sp?.hours) || 1}/>}
  </main>;
}
