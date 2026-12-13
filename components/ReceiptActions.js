'use client';
import {useState} from 'react';
export default function ReceiptActions({source='booking',id,staff=false,compact=false}){
 const url=`/api/receipts/${source}/${id}`;
 const [busy,setBusy]=useState(false),[message,setMessage]=useState(''),[history,setHistory]=useState(null);
 async function loadHistory(){
  try{const r=await fetch(url+'?history=1'),j=await r.json();if(!r.ok)throw Error(j.error);setHistory(j);}
  catch(e){setMessage(e.message||'Could not load history.');}
 }
 async function email(){
  if(!confirm('Email the current receipt to the customer’s saved email address?'))return;
  setBusy(true);setMessage('');
  try{const r=await fetch(url,{method:'POST'}),j=await r.json();if(!r.ok)throw Error(j.error);setMessage([j.message,j.warning].filter(Boolean).join(' '));if(history)await loadHistory();}
  catch(e){setMessage(e.message||'Could not email receipt.');}finally{setBusy(false);}
 }
 return <div className={`receiptActions${compact?' compactReceiptActions':''}`}>
  <div className="receiptButtons">
   {staff&&<button type="button" className="miniButton" disabled={busy} onClick={email}>{busy?'Sending…':'Send receipt'}</button>}
   <a className="miniButton" href={url}>Download receipt PDF</a>
  </div>
  {message&&<p role="status">{message}</p>}
  <details onToggle={e=>{if(e.currentTarget.open)loadHistory();}}><summary>{staff?'Receipt history / resend':'Receipt history'}</summary>
   {!history?<p>Loading…</p>:<>
    {!history.documents.length&&<p>No saved receipts yet.</p>}
    {history.documents.map(d=><div key={d.id}><a className="textLink" href={`${url}?version=${d.id}`}>{d.number} · {new Date(d.created_at).toLocaleDateString('en-GB')}</a></div>)}
    {staff&&history.activity.map((a,i)=><small key={i} className="receiptHistoryEntry">{a.status} · {a.recipient} · {new Date(a.sent_at||a.created_at).toLocaleString('en-GB')}</small>)}
    {staff&&<small>Use Send receipt above to resend the current version.</small>}
   </>}
  </details>
 </div>;
}
