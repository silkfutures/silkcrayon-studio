// A home-screen app can retain server-rendered pages for days while suspended.
// Refresh their data on return, and while visible, without replacing local form state.
export function watchAdminFreshness({refresh,win,doc,now=()=>Date.now(),intervalMs=60_000}){
 let lastRefresh=-Infinity,pending=false,disposed=false,blurTimer;
 function check(){
  if(disposed||doc.visibilityState==='hidden'||win.navigator.onLine===false)return;
  const active=doc.activeElement;
  if((active&&(active.isContentEditable||['INPUT','TEXTAREA','SELECT'].includes(active.tagName)))||doc.querySelector('form[aria-busy="true"]')){pending=true;return;}
  if(now()-lastRefresh<5_000)return;
  lastRefresh=now();pending=false;
  refresh();
 }
 function afterEditing(){
  if(!pending)return;
  win.clearTimeout(blurTimer);
  blurTimer=win.setTimeout(check,0);
 }
 const timer=win.setInterval(check,intervalMs);
 win.addEventListener('focus',check);
 win.addEventListener('pageshow',check);
 win.addEventListener('online',check);
 doc.addEventListener('visibilitychange',check);
 doc.addEventListener('focusout',afterEditing);
 return ()=>{
  disposed=true;
  win.clearInterval(timer);win.clearTimeout(blurTimer);
  win.removeEventListener('focus',check);
  win.removeEventListener('pageshow',check);
  win.removeEventListener('online',check);
  doc.removeEventListener('visibilitychange',check);
  doc.removeEventListener('focusout',afterEditing);
 };
}
