import {NextResponse} from 'next/server';
import {getStaffContext} from '../../../../../lib/auth';
import {getCustomerContext} from '../../../../../lib/customerAuth';
import {getAdminDb} from '../../../../../lib/supabase';
import {loadReceipt,ensureReceipt,sendReceipt,receiptMailSource} from '../../../../../lib/receipts';
import {documentFilename,numbered} from '../../../../../lib/documentNumber';
import {renderDocumentPdf} from '../../../../../lib/documentPdf';
export const runtime='nodejs';
export const dynamic='force-dynamic';
const json=(body,status=200)=>NextResponse.json(body,{status,headers:{'Cache-Control':'private, no-store'}});
async function load(params,ownerOnly=false){
 const {source,id}=await params;
 if(!['booking','studio_payment','mix_job'].includes(source)||! /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id))return {response:json({error:'Not found.'},404)};
 const staff=await getStaffContext(),owner=staff?.profile?.role==='owner';
 const customer=owner||ownerOnly?null:(await getCustomerContext())?.customer;
 if(!owner&&!customer)return {response:json({error:'Owner or customer access required.'},staff||ownerOnly?403:401)};
 const db=getAdminDb(),x=await loadReceipt(db,source,id);
 if(!x||(!owner&&x.record.customer_id!==customer.id))return {response:json({error:'No eligible receipt found.'},404)};
 return {db,source,id,x,owner,staff};
}
export async function GET(req,{params}){
 try{
  const a=await load(params);if(a.response)return a.response;
  const {db,source,id,x,owner}=a,search=new URL(req.url).searchParams;
  if(search.get('history')==='1'){
   const {data,error}=await db.from('studio_documents').select('id,kind,display_number,created_at,snapshot').eq('source_type',source).eq('source_id',id).eq('kind','receipt').order('id',{ascending:false});
   if(error)throw error;
   const docs=(data||[]).filter(d=>owner||Boolean(x.customer.email&&d.snapshot?.customer?.email?.toLowerCase()===x.customer.email.toLowerCase())).map(({snapshot,...d})=>numbered(d));
   let activity=[];
   if(owner&&docs.length){
    const sources=docs.flatMap(d=>[receiptMailSource(d),receiptMailSource(d,true),`PDF receipt · ${d.number}`]);
    const {data:sent,error:e}=await db.from('message_activity').select('source,status,recipient,created_at,sent_at').in('source',sources).order('created_at',{ascending:false}).limit(100);
    if(e)throw e;activity=sent||[];
   }
   return json({documents:docs,activity});
  }
  let doc;
  if(search.has('version')){
   const v=search.get('version');if(!/^\d+$/.test(v))return json({error:'Not found.'},404);
   const {data,error}=await db.from('studio_documents').select('*').eq('id',v).eq('source_type',source).eq('source_id',id).eq('kind','receipt').maybeSingle();
   if(error)throw error;if(!data||(!owner&&(!x.customer.email||data.snapshot?.customer?.email?.toLowerCase()!==x.customer.email.toLowerCase())))return json({error:'Not found.'},404);doc=numbered(data);
  }else doc=await ensureReceipt(db,source,x);
  const bytes=await renderDocumentPdf(doc);
  return new Response(bytes,{headers:{'Content-Type':'application/pdf','Content-Disposition':`attachment; filename="${documentFilename(doc)}"`,'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}});
 }catch(e){console.error('Receipt download failed',e);return json({error:'Could not load receipt. Please retry.'},500);}
}
export async function POST(req,{params}){
 try{
  if(req.headers.get('origin')!==new URL(req.url).origin)return json({error:'Invalid request origin.'},403);
  const a=await load(params,true);if(a.response)return a.response;
  const result=await sendReceipt(a.db,a.source,a.x,{actor:{id:a.staff.user.id,name:a.staff.profile.full_name,role:a.staff.profile.role}});
  return result.ok?json({ok:true,message:`Receipt ${result.number} emailed to ${a.x.customer.email}.`,warning:result.auditWarning}):json({error:result.error||'Receipt email failed.'},502);
 }catch(e){console.error('Receipt email failed',e);return json({error:'Could not email receipt. Please retry.'},500);}
}
