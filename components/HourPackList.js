'use client';
import {useEffect,useState,useTransition} from 'react';
import {useRouter} from 'next/navigation';
import Link from 'next/link';
import {formatGBP} from '../lib/services';
import {packTime} from '../lib/dates';
import styles from './HourPacks.module.css';

function PackRow({pack}){
  const active=pack.remaining>0;
  const check=pack.state==='Check credit';
  return <article className={styles.row}>
    <div className={styles.identity}>
      <div className={styles.kicker}>{pack.type} · {pack.hours}h</div>
      <h2>{pack.name}</h2>
      {pack.artist && pack.artist!==pack.name && <span>{pack.artist}</span>}
      <span data-sensitive="contact">{pack.email}</span>
      {pack.customerId && <Link className={styles.link} href={'/admin/artists/'+pack.customerId}>Client profile →</Link>}
    </div>
    <div>
      <small>{pack.estimated?'Recorded':'Paid'} · {packTime(pack.date)}</small>
      <strong data-sensitive="financial">{formatGBP(pack.amount)}</strong>
      {pack.refund>0 && <span data-sensitive="financial">{formatGBP(pack.refund)} refunded</span>}
    </div>
    <div>
      <span className={styles.badge} data-state={check?'warning':active?'active':'other'}>{pack.state}</span>
      {pack.remaining!=null && <strong>{pack.spent}h used · {pack.remaining}h left</strong>}
      {pack.expiresAt && <span>Expiry · {packTime(pack.expiresAt)}</span>}
      {pack.state==='Credited' && <span>Shared balance on client profile</span>}
      {check && <span>Check the payment and credited hours before booking.</span>}
    </div>
  </article>;
}

export default function HourPackList({packs,initialPage=1}){
  const [query,setQuery]=useState('');
  const [filter,setFilter]=useState('All');
  const [page,setPage]=useState(initialPage);
  const [copied,setCopied]=useState('');
  const [pending,startTransition]=useTransition();
  const router=useRouter();
  useEffect(()=>{
    const refresh=()=>{if(!document.hidden) router.refresh()};
    const timer=setInterval(refresh,60000);
    document.addEventListener('visibilitychange',refresh);
    return ()=>{clearInterval(timer);document.removeEventListener('visibilitychange',refresh)};
  },[router]);
  const search=query.trim().toLowerCase();
  const shown=packs.filter(p=>(filter==='All' || p.state===filter) &&
    [p.name,p.artist,p.email,p.type,formatGBP(p.amount),packTime(p.date)].join(' ').toLowerCase().includes(search));
  const pages=Math.max(1,Math.ceil(shown.length/20));
  const current=Math.min(page,pages);
  const visible=shown.slice((current-1)*20,current*20);
  const states=Array.from(new Set(packs.map(p=>p.state)));
  if(filter!=='All'&&!states.includes(filter)) states.push(filter);
  async function copyLink(){
    try {await navigator.clipboard.writeText('https://silkcrayon.com/account/book');setCopied('Copied');}
    catch {setCopied('Select and copy the link.');}
  }
  return <>
    <section className={styles.list}>
      <div className={styles.controls}>
        <input type="search" aria-label="Search purchases" placeholder="Name, email or amount" value={query} onChange={e=>{setQuery(e.target.value);setPage(1)}}/>
        <select aria-label="Filter hour packs" value={filter} onChange={e=>{setFilter(e.target.value);setPage(1)}}>
          <option value="All">All statuses</option>
          {states.map(state=><option key={state}>{state}</option>)}
        </select>
        <button type="button" className="button outline" disabled={pending} onClick={()=>startTransition(()=>router.refresh())}>{pending?'Refreshing…':'Refresh'}</button>
      </div>
      <p aria-live="polite" className={styles.caption}>{shown.length} {shown.length===1?'purchase':'purchases'} · Newest first</p>
      {visible.map(pack=><PackRow key={pack.id} pack={pack}/>)}
      {pages>1 && <nav aria-label="Purchase pages" className={styles.pages}>
        <button type="button" className="button outline small" disabled={current===1} onClick={()=>setPage(current-1)}>Previous</button>
        <span>Page {current} of {pages}</span>
        <button type="button" className="button outline small" disabled={current===pages} onClick={()=>setPage(current+1)}>Next</button>
      </nav>}
      {!shown.length && <p className={styles.empty}>{packs.length?'No matching purchases.':'No completed hour pack purchases yet.'}</p>}
    </section>
    <section className={styles.help}>
      <div><h2>Helping a customer book?</h2>
        <p>Share this link. They can sign in with the email used for their hours and choose a slot without paying again.</p>
        <span className={styles.address}>https://silkcrayon.com/account/book</span>
      </div>
      <div><button type="button" className="button outline" onClick={copyLink}>Copy booking link</button><span role="status">{copied}</span></div>
    </section>
  </>;
}
