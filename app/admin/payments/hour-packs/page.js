import Link from 'next/link';
import AdminNav from '../../../../components/AdminNav';
import HourPackList from '../../../../components/HourPackList';
import {requireOwner} from '../../../../lib/auth';
import {getAdminDb} from '../../../../lib/supabase';
import {loadHourPacks} from '../../../../lib/hourPacks';

export const dynamic='force-dynamic';
export default async function HourPacks({searchParams}){
  const {profile}=await requireOwner();
  const {customer,page}=await searchParams;
  const initialPage=Math.max(1,Math.floor(Number(page)||1));
  const customerId=typeof customer==='string' && /^[0-9a-f-]{36}$/i.test(customer) ? customer : null;
  let packs;
  try { packs=await loadHourPacks(getAdminDb(),{customerId}); }
  catch { packs=null; }
  return <main className="adminPage">
    <header className="adminHeader">
      <div><p className="eyebrow">Silkcrayon OS · Money</p><h1>Hour packs</h1>
        <p className="muted">Purchases appear as soon as payment is confirmed, even before a session is booked. All times are UK time.</p>
      </div>
      <AdminNav profile={profile}/>
    </header>
    <nav className="osOwnerQuick" aria-label="Hour pack navigation">
      <Link href="/admin/payments">← Payments</Link>
      {customerId && <Link href="/admin/payments/hour-packs">Show all customers</Link>}
    </nav>
    {packs ? <HourPackList key={customerId||'all'} packs={packs} initialPage={initialPage}/> :
      <section className="adminSection" role="alert">Couldn’t load hour packs. <a className="textLink" href="">Reload purchases →</a></section>}
  </main>;
}
