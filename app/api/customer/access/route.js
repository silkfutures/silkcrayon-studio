import {publicFormGuard} from "../../../../lib/publicFormGuard";
import { NextResponse } from 'next/server';
import { getAdminDb } from '../../../../lib/supabase';
import { newToken, tokenHash } from '../../../../lib/customerAuth';
import { sendEmail, customerAccessEmail } from '../../../../lib/notifications';
import {rateLimit} from '../../../../lib/rateLimit';
export async function POST(req){
  let submitted;try{submitted=Object.fromEntries(await req.clone().formData())}catch{return NextResponse.json({error:'Invalid form submission.'},{status:400})}
  const book=submitted.next==='book';
  const loginUrl=flag=>new URL(`/account/login?${flag}=1${book?'&next=book':''}`,req.url);
  const blocked=await publicFormGuard(req,submitted,{lead:false});
  if(blocked)return NextResponse.redirect(loginUrl('error'),303);

  const fd=await req.formData();const email=String(fd.get('email')||'').trim().toLowerCase();if(!await rateLimit(req,{scope:'customer-access',limit:5,windowSeconds:900,identity:email}))return NextResponse.redirect(loginUrl('sent'),303);const done=()=>NextResponse.redirect(loginUrl('sent'),303);
  if(!email||!email.includes('@'))return done();
  const db=getAdminDb();const {data:c}=await db.from('customers').select('id,full_name,artist_name,email').eq('email',email).maybeSingle();if(!c)return done();
  await db.from('customer_access_tokens').delete().eq('customer_id',c.id).is('used_at',null);
  const token=newToken(),expires=new Date(Date.now()+30*60*1000).toISOString();const {error}=await db.from('customer_access_tokens').insert({customer_id:c.id,token_hash:tokenHash(token),expires_at:expires});if(error)return done();
  const configured=String(process.env.NEXT_PUBLIC_SITE_URL||'').trim().replace(/\/$/,'');const base=(!configured||/silkcrayon-studio\.vercel\.app/i.test(configured))?'https://silkcrayon.com':configured;const msg=customerAccessEmail(c,`${base}/account/access?token=${encodeURIComponent(token)}${book?'&next=%2Faccount%2Fbook':''}`);const sent=await sendEmail({to:c.email,...msg});if(!sent.ok)console.error('Customer access email failed',sent.error||sent);return done();
}

