import { NextResponse } from 'next/server';
import { getAdminDb } from '../../../lib/supabase';
import { tokenHash, createCustomerSession } from '../../../lib/customerAuth';

export async function GET(req){
  const url=new URL(req.url);
  const back=status=>{
    const target=new URL('/account/login',req.url);
    target.searchParams.set(status,'1');
    if(url.searchParams.get('next')==='/account/book')target.searchParams.set('next','/account/book');
    return NextResponse.redirect(target);
  };
  try{
    const token=url.searchParams.get('token');
    if(!token) return back('invalid');

    const db=getAdminDb();
    const now=new Date().toISOString();
    const {data:access,error}=await db
      .from('customer_access_tokens')
      .select('*')
      .eq('token_hash',tokenHash(token))
      .is('used_at',null)
      .gt('expires_at',now)
      .maybeSingle();

    if(error){
      console.error('Customer access lookup failed',error);
      return back('error');
    }
    if(!access) return back('invalid');

    const session=await createCustomerSession(access.customer_id);
    const {error:updateError}=await db.from('customer_access_tokens').update({used_at:now}).eq('id',access.id);
    if(updateError) console.error('Customer access token update failed',updateError);

    const next=String(url.searchParams.get('next')||'/account');
    const safeNext=next.startsWith('/account/')&&!next.startsWith('//')?next:'/account';
    const destination=new URL(safeNext,req.url);
    const checkoutId=url.searchParams.get("session_id");
    if(checkoutId)destination.searchParams.set("session_id",checkoutId);
    const res=NextResponse.redirect(destination);
    res.cookies.set('sc_customer_session',session.token,{
      httpOnly:true,
      secure:process.env.NODE_ENV==='production',
      sameSite:'lax',
      path:'/',
      maxAge:30*24*60*60
    });
    return res;
  }catch(error){
    console.error('Customer magic-link login failed',error);
    return back('error');
  }
}
