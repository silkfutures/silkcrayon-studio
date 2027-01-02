'use client';
import {useEffect} from 'react';
import {usePathname,useRouter} from 'next/navigation';
import {watchAdminFreshness} from '../lib/adminFreshness';

export default function AdminLiveRefresh(){
 const router=useRouter(),pathname=usePathname();
 useEffect(()=>{
  if(pathname==='/admin/login'||pathname==='/admin/setup')return;
  return watchAdminFreshness({refresh:()=>router.refresh(),win:window,doc:document});
 },[router,pathname]);
 return null;
}
