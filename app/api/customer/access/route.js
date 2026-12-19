import {publicFormGuard} from '../../../../lib/publicFormGuard';
import {NextResponse} from 'next/server';
import {getAdminDb} from '../../../../lib/supabase';
import {newToken,tokenHash} from '../../../../lib/customerAuth';
import {sendEmail,customerAccessEmail} from '../../../../lib/notifications';
import {rateLimit} from '../../../../lib/rateLimit';

export async function POST(req){
  let submitted;
  try { submitted=Object.fromEntries(await req.formData()); }
  catch { return NextResponse.json({error:'Invalid form submission.'},{status:400}); }

  const booking=submitted.next==='book'||submitted.next==='/account/book';
  function back(status){
    const url=new URL('/account/login',req.url);
    url.searchParams.set(status,'1');
    if(booking) url.searchParams.set('next','/account/book');
    return NextResponse.redirect(url,303);
  }
  const blocked=await publicFormGuard(req,submitted,{lead:false});
  if(blocked) return back(blocked.status===429?'busy':'error');
  const email=String(submitted.email||'').trim().toLowerCase();
  if(!await rateLimit(req,{scope:'customer-access',limit:5,windowSeconds:900,identity:email})) return back('busy');
  const db=getAdminDb();
  const {data:customer,error:lookupError}=await db.from('customers').select('id,full_name,artist_name,email').eq('email',email).maybeSingle();
  if(lookupError) return back('error');
  if(!customer) return back('sent');
  await db.from('customer_access_tokens').delete().eq('customer_id',customer.id).is('used_at',null);
  const token=newToken(),expires=new Date(Date.now()+30*60*1000).toISOString();
  const {error}=await db.from('customer_access_tokens').insert({customer_id:customer.id,token_hash:tokenHash(token),expires_at:expires});
  if(error){console.error('Could not prepare sign-in link',error.code);return back('sent');}
  const configured=String(process.env.NEXT_PUBLIC_SITE_URL||'').trim().replace(/\/$/,'');
  const base=(!configured||/silkcrayon-studio\.vercel\.app/i.test(configured))?'https://silkcrayon.com':configured;
  const link=new URL('/account/access',base);
  link.searchParams.set('token',token);
  if(booking) link.searchParams.set('next','/account/book');
  const msg=customerAccessEmail(customer,link.toString());
  const sent=await sendEmail({to:customer.email,...msg});
  if(!sent.ok) console.error('Customer access email failed',sent.error);
  return back('sent');
}
