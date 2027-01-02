const CACHE='silkcrayon-os-v20-12-43';
const CORE=['/logo.png','/icons/icon-192.png','/icons/icon-512.png'];
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(CORE)).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil((async()=>{for(const k of await caches.keys())if(k!==CACHE)await caches.delete(k);await self.clients.claim()})()));
self.addEventListener('fetch',e=>{const url=new URL(e.request.url);if(e.request.method!=='GET'||url.origin!==location.origin)return;
 if(e.request.mode==='navigate'){e.respondWith(fetch(e.request,{cache:'no-store'}).catch(()=>new Response('Silkcrayon is temporarily offline. Please reconnect and try again.',{status:503,headers:{'content-type':'text/plain'}})));return}
 // Authenticated data and React server payloads must never reuse a stored response.
 if(url.pathname==='/admin'||url.pathname.startsWith('/admin/')||url.pathname==='/api'||url.pathname.startsWith('/api/')||e.request.headers.get('RSC')==='1'||url.searchParams.has('_rsc')){e.respondWith(fetch(e.request,{cache:'no-store'}));return}
 e.respondWith(caches.match(e.request).then(hit=>hit||fetch(e.request).then(r=>{if(r.ok&&['style','script','image','font'].includes(e.request.destination)){const copy=r.clone();caches.open(CACHE).then(c=>c.put(e.request,copy))}return r})))});
