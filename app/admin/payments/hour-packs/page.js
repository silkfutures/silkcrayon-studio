import Link from 'next/link';
import AdminNav from '../../../../components/AdminNav';
import HourPackSales from '../../../../components/HourPackSales';
import {requireOwner} from '../../../../lib/auth';
import {getAdminDb} from '../../../../lib/supabase';
export const dynamic='force-dynamic';
export default async function HourPacksPage({searchParams}){
 const ctx=await requireOwner(),sp=await searchParams;
 const page=Math.max(1,Math.min(100000,Math.floor(Number(sp?.page)||1)));
 return <main className="engineerApp"><header className="mobileTop"><div><p className="eyebrow">Payments</p><h1>Hour packs.</h1></div><AdminNav profile={ctx.profile}/></header>
 <div className="appBackRow"><Link className="backLink" href="/admin/payments">← Money</Link></div>
 <HourPackSales db={getAdminDb()} page={page} size={20} full/>
 </main>;
}
