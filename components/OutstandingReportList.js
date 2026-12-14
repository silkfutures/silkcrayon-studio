"use client";

import {useRef,useState} from 'react';
import {useRouter} from 'next/navigation';
import Link from 'next/link';
import ReportTaskAction from './ReportTaskAction';
import {batchReportSnapshot,reportProjectOptions} from '../lib/batchSessionReports';
import {formatUkDate} from '../lib/dates';
import styles from './OutstandingReportList.module.css';

const artist=b=>b.customers?.artist_name||b.customers?.full_name||'Unknown artist';
const dateLabel=b=>`${formatUkDate(b.booking_date,{year:true})} · ${String(b.start_time).slice(0,5)} · ${Number(b.duration_minutes)/60}h booked`;
const reportLink=b=>`/admin/sessions?booking=${b.id}`;
const defaults=b=>({actualHours:String(Number(b.duration_minutes)/60),engineerUserId:b.engineer_user_id||'',projectStatus:'',workCompleted:''});

export default function OutstandingReportList({bookings,staff,owner,batchAvailable=true}){
 const router=useRouter(),lock=useRef(false);
 const [mode,setMode]=useState('list'),[selected,setSelected]=useState([]),[drafts,setDrafts]=useState({}),[confirmed,setConfirmed]=useState(false),[sendFollowup,setSendFollowup]=useState(false);
 const [busy,setBusy]=useState(false),[processed,setProcessed]=useState(0),[outcome,setOutcome]=useState(null),[saved,setSaved]=useState([]);
 const rows=bookings.filter(b=>!saved.includes(b.id));
 const chosen=rows.filter(b=>selected.includes(b.id));
 const staffName=id=>{const person=staff.find(s=>s.user_id===id);return person&&(person.engineer_name||person.full_name);};
 const eligible=b=>Boolean(batchAvailable&&staff.length&&(b.customers?.artist_name||b.customers?.full_name)&&Number(b.duration_minutes)>0&&(!b.engineer_user_id||staffName(b.engineer_user_id)));
 const selectable=rows.filter(eligible);
 const allSelected=selectable.length>0&&selectable.every(b=>selected.includes(b.id));
 function toggle(id){setSelected(prev=>prev.includes(id)?prev.filter(x=>x!==id):[...prev,id]);}
 function begin(){setSelected([]);setDrafts({});setOutcome(null);setMode('select');}
 function review(){
  setDrafts(Object.fromEntries(chosen.map(b=>[b.id,drafts[b.id]||defaults(b)])));
  setConfirmed(false);setSendFollowup(false);setMode('review');
 }
 function edit(id,key,value){setDrafts(prev=>({...prev,[id]:{...prev[id],[key]:value}}));setConfirmed(false);}
 function cancel(){setMode('list');setSelected([]);setDrafts({});setConfirmed(false);}
 async function submit(e){
  e.preventDefault();
  if(lock.current||!confirmed||!chosen.length)return;
  lock.current=true;setBusy(true);setProcessed(0);setOutcome(null);
  const successes=[],failures=[],warnings=[];
  try{
   for(const b of chosen){
    try{
     const response=await fetch('/api/admin/sessions',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({
      batchReport:true,confirmRoutine:true,...batchReportSnapshot(b),...drafts[b.id],sendFollowup,
     })});
     const result=await response.json();
     if(response.ok&&result.ok){
      successes.push(b.id);
      if(result.payout?.error)warnings.push({label:`${artist(b)} · ${formatUkDate(b.booking_date,{short:true})}`,message:'Report saved; engineer payout needs checking.'});
     }else failures.push({label:`${artist(b)} · ${formatUkDate(b.booking_date,{short:true})}`,message:response.status>=500?'Save not confirmed. Check the session before retrying.':result.error||'Could not save report.'});
    }catch{
     failures.push({label:`${artist(b)} · ${formatUkDate(b.booking_date,{short:true})}`,message:'Save not confirmed. Check the session before retrying.'});
    }
    setProcessed(n=>n+1);
   }
  }finally{
   setSaved(prev=>[...prev,...successes]);
   setOutcome({count:successes.length,failures,warnings});
   setBusy(false);lock.current=false;cancel();router.refresh();
  }
 }
 return <div className={styles.wrap}>
  {outcome&&<div className={styles.result} role="status">
   <b>{outcome.count} report{outcome.count===1?'':'s'} completed.</b>
   {outcome.failures.length>0&&<p>{outcome.failures.length} not confirmed. Check the remaining reports before submitting again.</p>}
   {[...outcome.failures,...outcome.warnings].map((r,i)=><p key={i}><strong>{r.label}:</strong> {r.message}</p>)}
  </div>}
  {mode==='list'&&<>
   <p>Complete reports individually or select several at once. Removing a task retains the booking and payment history.</p>
   {selectable.length>0&&<button className={styles.primary} type="button" onClick={begin}>Batch complete reports</button>}
  </>}
  {mode==='select'&&<div className={styles.toolbar}>
   <label className={styles.check}><input type="checkbox" checked={allSelected} onChange={e=>setSelected(e.target.checked?selectable.map(b=>b.id):[])}/> Select all eligible ({selectable.length})</label>
   <button type="button" className={styles.secondary} onClick={cancel}>Cancel</button>
  </div>}
  {mode!=='review'&&<div className="engSessionStack">
   {rows.length?rows.map(b=><article className={`engRecent ${mode==='select'?styles.selectRow:''}`} key={b.id}>
    {mode==='select'?<label className={styles.selectLabel}>
     <input type="checkbox" checked={selected.includes(b.id)} disabled={!eligible(b)} onChange={()=>toggle(b.id)}/>
     <span><b>{artist(b)}</b><small>{dateLabel(b)}</small>{!eligible(b)&&<small>Complete individually</small>}</span>
    </label>:<><div><b>{artist(b)}</b><small>{dateLabel(b)}</small></div><div className="reportTaskActions"><Link className="textLink" href={reportLink(b)}>Complete report →</Link>{owner&&<ReportTaskAction bookingId={b.id}/>}</div></>}
   </article>):<p>All session reports are up to date.</p>}
  </div>}
  {mode==='select'&&<div className={styles.actions}>
   <span>{chosen.length} selected</span>
   <button className={styles.primary} type="button" onClick={review} disabled={!chosen.length}>Review {chosen.length||''} report{chosen.length===1?'':'s'} →</button>
  </div>}
  {mode==='review'&&<form className={styles.review} onSubmit={submit} aria-busy={busy}>
   <div className={styles.toolbar}><h3>Review {chosen.length} report{chosen.length===1?'':'s'}</h3><button className={styles.secondary} type="button" disabled={busy} onClick={()=>{setMode('select');setConfirmed(false);}}>Back</button></div>
   <p>Verify the hours and engineer for each session. Use the individual report for disputes, absences or additional customer payments.</p>
   {chosen.map(b=>{const draft=drafts[b.id]||defaults(b);return <fieldset className={styles.reviewCard} key={b.id} disabled={busy}>
    <legend>{artist(b)}</legend><small>{dateLabel(b)}</small>
    <div className={styles.fields}>
     <label>Actual hours<input type="number" min="0.25" max="24" step="any" required value={draft.actualHours} onChange={e=>edit(b.id,'actualHours',e.target.value)}/></label>
     <label>Engineer{b.engineer_user_id?<input readOnly value={staffName(b.engineer_user_id)||'Unavailable'}/>:<select required value={draft.engineerUserId} onChange={e=>edit(b.id,'engineerUserId',e.target.value)}><option value="">Choose engineer</option>{staff.map(s=><option key={s.user_id} value={s.user_id}>{s.engineer_name||s.full_name}{s.role==='owner'?' · Owner':''}</option>)}</select>}</label>
    </div>
    <label>Project status<select value={draft.projectStatus} onChange={e=>edit(b.id,'projectStatus',e.target.value)}>{reportProjectOptions.map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></label>
    <label>Work completed (optional)<textarea rows={2} maxLength={4000} value={draft.workCompleted} onChange={e=>edit(b.id,'workCompleted',e.target.value)}/></label>
   </fieldset>})}
   <div className={styles.confirm}>
    <label className={styles.check}><input type="checkbox" checked={confirmed} disabled={busy} onChange={e=>setConfirmed(e.target.checked)} required/><span>I confirm each selected session took place, the hours and engineer are accurate, and there are no issues to flag.</span></label>
    <p>Saving creates separate reports and completes each booking. Normal engineer payout rules apply; eligible payments may be released automatically. Customer payment records are not changed.</p>
    <label className={styles.check}><input type="checkbox" checked={sendFollowup} disabled={busy} onChange={e=>setSendFollowup(e.target.checked)}/><span>Send the usual artist follow-up emails</span></label>
   </div>
   <button type="submit" className={styles.primary} disabled={busy||!confirmed||!chosen.length}>{busy?`Saving… ${processed} processed`:`Complete ${chosen.length} report${chosen.length===1?'':'s'}`}</button>
   {busy&&<p role="status">Keep this page open while the reports are saved.</p>}
  </form>}
 </div>;
}
