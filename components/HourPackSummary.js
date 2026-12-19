import Link from 'next/link';
import {loadHourPacks} from '../lib/hourPacks';
import {formatGBP} from '../lib/services';
import styles from './HourPacks.module.css';

import {packTime} from '../lib/dates';
export default async function HourPackSummary({db,customerId}){
  const href='/admin/payments/hour-packs'+(customerId?'?customer='+encodeURIComponent(customerId):'');
  let pack;
  try { [pack]=await loadHourPacks(db,{customerId,limit:1}); }
  catch { return <Link href={href} className={styles.summary}>Hour packs unavailable · Try again →</Link>; }
  if(customerId && !pack) return null;
  return <Link className={styles.summary} href={href} prefetch={false}>
    <div><span className={styles.kicker}>Hour packs{pack?' · Latest purchase':''}</span>
      {pack ? <>
        <strong data-sensitive="financial">{customerId?pack.type:pack.name} · {pack.hours}h · {formatGBP(pack.amount)}</strong>
        <span>{packTime(pack.date)} UK{pack.estimated?' (estimated)':''} · {pack.state}
          {pack.remaining!=null && pack.remaining>0 && ` · ${pack.remaining}h left`}</span>
      </> : <strong>No purchases yet</strong>}
    </div><b>View packs →</b>
  </Link>;
}
