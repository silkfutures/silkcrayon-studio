import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFile} from 'node:fs/promises';

const registrationSource=await readFile(new URL('../components/PwaRegister.js',import.meta.url),'utf8');
const workerSource=await readFile(new URL('../public/sw.js',import.meta.url),'utf8');
const flush=()=>new Promise(resolve=>setImmediate(resolve));
function eventTarget(extra={}){
  const listeners=new Map();
  return Object.assign({
    addEventListener(name,fn){if(!listeners.has(name))listeners.set(name,new Set());listeners.get(name).add(fn)},
    removeEventListener(name,fn){listeners.get(name)?.delete(fn)},
    emit(name){for(const fn of listeners.get(name)||[])fn({type:name})},
    listenerCount(){return [...listeners.values()].reduce((n,set)=>n+set.size,0)}
  },extra);
}
async function page({controller=null,pendingRegistration=false}={}){
  let now=Date.parse('2026-12-28T15:00:00Z'),cleanup,reloads=0,updates=0,resolveRegistration,resolveUpdate;
  let holdUpdate=false,failUpdate=false;
  const timers=new Map(),registerCalls=[];
  const registration={update(){updates++;return holdUpdate?new Promise(resolve=>{resolveUpdate=resolve}):failUpdate?Promise.reject(Error('Offline')):Promise.resolve()}};
  const workers=eventTarget({controller,register(url,options){registerCalls.push({url,options});return pendingRegistration?new Promise(resolve=>{resolveRegistration=resolve}):Promise.resolve(registration)}});
  const document=eventTarget({hidden:false});
  const window=eventTarget({location:{reload(){reloads++}}});
  const navigator={serviceWorker:workers,onLine:true};
  const context={useEffect:fn=>{cleanup=fn()},navigator,window,document,Date:{now:()=>now},setInterval(fn,delay){const id=timers.size+1;timers.set(id,{fn,delay});return id},clearInterval:id=>timers.delete(id)};
  vm.runInNewContext(registrationSource.replace(/^import .*;\n/gm,'').replace('export default function','function')+'\nPwaRegister();',context);
  await flush();
  return {workers,document,window,navigator,timers,registerCalls,get updates(){return updates},get reloads(){return reloads},advance:ms=>{now+=ms},cleanup:()=>cleanup(),hold:()=>{holdUpdate=true},release:()=>{holdUpdate=false;resolveUpdate()},fail:()=>{failUpdate=true},finishRegistration:()=>resolveRegistration(registration)};
}

const app=await page();
assert.equal(app.registerCalls[0].url,'/sw.js?v=20.12.43');
assert.equal(app.registerCalls[0].options.updateViaCache,'none');
app.window.emit('pageshow');app.window.emit('online');app.document.emit('visibilitychange');
await flush();
assert.equal(app.updates,0,'Registration already checks on mount');
app.advance(61_000);
app.document.emit('visibilitychange');app.window.emit('pageshow');app.window.emit('online');
await flush();
assert.equal(app.updates,1,'Resume events are deduplicated');
app.document.hidden=true;app.advance(61_000);app.document.emit('visibilitychange');
await flush();assert.equal(app.updates,1,'Hidden apps do not check');
app.document.hidden=false;app.navigator.onLine=false;app.window.emit('online');
await flush();assert.equal(app.updates,1,'Offline apps do not check');
app.navigator.onLine=true;app.hold();app.window.emit('online');
await flush();assert.equal(app.updates,2);
app.advance(61_000);app.window.emit('pageshow');
await flush();assert.equal(app.updates,2,'An in-flight update is not duplicated');
app.release();await flush();
app.fail();app.window.emit('pageshow');await flush();
assert.equal(app.updates,3,'A failed update is safely handled');
app.advance(3_600_000);[...app.timers.values()][0].fn();await flush();
assert.equal(app.updates,4,'The hourly fallback still checks');
assert.equal([...app.timers.values()][0].delay,3_600_000);
app.workers.controller={id:'first'};app.workers.emit('controllerchange');
assert.equal(app.reloads,0,'First installation preserves in-progress forms');
app.workers.controller={id:'replacement'};app.workers.emit('controllerchange');app.workers.emit('controllerchange');
assert.equal(app.reloads,1,'An updated controller reloads once');
app.cleanup();
assert.equal(app.timers.size,0);assert.equal(app.window.listenerCount()+app.document.listenerCount()+app.workers.listenerCount(),0);
app.advance(61_000);app.window.emit('online');await flush();assert.equal(app.updates,4,'Unmount removes resume checks');
const disposed=await page({pendingRegistration:true});disposed.cleanup();disposed.finishRegistration();await flush();
assert.equal(disposed.timers.size,0,'A late registration result does not restore timers after unmount');

function worker({cacheHit=true,offline=false}={}){
  const handlers=new Map(),fetches=[],lookups=[],writes=[],deleted=[],opened=[],installed=[];
  let skipped=0,claimed=0;
  const self={addEventListener:(name,fn)=>handlers.set(name,fn),skipWaiting:async()=>{skipped++},clients:{claim:async()=>{claimed++}}};
  const cache={addAll:async urls=>installed.push(...urls),put:async(req,response)=>writes.push({req,response})};
  const caches={open:async name=>{opened.push(name);return cache},keys:async()=>['silkcrayon-os-v20-4-7','silkcrayon-os-v20-12-43'],delete:async name=>deleted.push(name),match:async req=>{lookups.push(req);return cacheHit?new Response('stale cached data'):undefined}};
  vm.runInNewContext(workerSource,{self,caches,location:{origin:'https://silkcrayon.com'},URL,Response,fetch:async(request,options)=>{fetches.push({request,options});if(offline)throw Error('Offline');return new Response('fresh data')}});
  async function request(path,{method='GET',mode='cors',destination='',headers={}}={}){
    let response;
    handlers.get('fetch')({request:{url:new URL(path,'https://silkcrayon.com').href,method,mode,destination,headers:new Headers(headers)},respondWith:value=>{response=value}});
    return response?await response:null;
  }
  async function lifecycle(name){let done;handlers.get(name)({waitUntil:value=>{done=value}});await done}
  return {request,lifecycle,fetches,lookups,writes,deleted,opened,installed,get skipped(){return skipped},get claimed(){return claimed}};
}
const live=worker();
for(const [path,options] of [
  ['/admin',{}],['/admin/calendar',{}],['/admin/engineer',{destination:'script'}],
  ['/api',{}],['/api/admin/bookings',{}],['/account',{headers:{RSC:'1'}}],
  ['/account?_rsc=payload',{}],['/booking',{mode:'navigate'}]
]){
  const response=await live.request(path,options);
  assert.equal(await response.text(),'fresh data',path);
  assert.equal(live.fetches.at(-1).options.cache,'no-store',path);
}
assert.equal(live.lookups.length,0,'Private routes and RSC bypass cache lookup even if stale entries exist');
assert.equal(live.writes.length,0);
assert.equal(await(await live.request('/icons/icon-192.png',{destination:'image'})).text(),'stale cached data');
assert.equal(live.lookups.length,1,'Static assets retain cache-first behavior');
assert.equal(await live.request('https://other.example/file.js',{destination:'script'}),null);
assert.equal(await live.request('/api/admin/bookings',{method:'POST'}),null);
assert.equal(live.fetches.length,8,'Cross-origin and non-GET requests remain untouched');
const freshStatic=worker({cacheHit:false});
await freshStatic.request('/_next/static/chunk.js',{destination:'script'});await flush();
assert.equal(freshStatic.writes.length,1,'New static assets are cached');
await freshStatic.lifecycle('install');await freshStatic.lifecycle('activate');
assert.equal(freshStatic.skipped,1);assert.equal(freshStatic.claimed,1);
assert.deepEqual(freshStatic.deleted,['silkcrayon-os-v20-4-7']);
assert(freshStatic.opened.every(name=>name==='silkcrayon-os-v20-12-43'));
assert.deepEqual(freshStatic.installed,['/logo.png','/icons/icon-192.png','/icons/icon-512.png']);
const offline=worker({offline:true});
const unavailable=await offline.request('/admin/calendar',{mode:'navigate'});
assert.equal(unavailable.status,503);assert.match(await unavailable.text(),/temporarily offline/);
await assert.rejects(()=>offline.request('/api/admin/bookings'),/Offline/);
assert.equal(offline.lookups.length,0,'Offline private requests never fall back to stale cached data');
console.log('PWA resume/update lifecycle, deduplication, teardown and private/RSC cache policies passed.');
