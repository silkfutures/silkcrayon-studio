import assert from 'node:assert/strict';
import {watchAdminFreshness} from '../lib/adminFreshness.js';

function setup(){
 const win=new EventTarget(),doc=new EventTarget(),intervals=new Map(),timeouts=new Map();
 let current=Date.parse('2026-12-28T18:00:00Z'),refreshes=0,id=0,busy=false;
 win.navigator={onLine:true};doc.visibilityState='visible';doc.activeElement=null;
 doc.querySelector=()=>busy?{}:null;
 win.setInterval=fn=>{intervals.set(++id,fn);return id};win.clearInterval=id=>intervals.delete(id);
 win.setTimeout=fn=>{timeouts.set(++id,fn);return id};win.clearTimeout=id=>timeouts.delete(id);
 const stop=watchAdminFreshness({refresh:()=>refreshes++,win,doc,now:()=>current});
 return {win,doc,stop,get count(){return refreshes},advance(ms){current+=ms},setBusy(v){busy=v},tick(){for(const fn of intervals.values())fn()},flush(){for(const [id,fn] of timeouts){timeouts.delete(id);fn()}},get timers(){return intervals.size+timeouts.size}};
}
const send=(target,event)=>target.dispatchEvent(new Event(event));

// iOS suspends the installed app for days, then returns it to the foreground.
const app=setup();assert.equal(app.count,0);
app.doc.visibilityState='hidden';app.advance(5*86400_000);app.tick();assert.equal(app.count,0);
app.doc.visibilityState='visible';send(app.doc,'visibilitychange');assert.equal(app.count,1);
send(app.win,'focus');send(app.win,'pageshow');assert.equal(app.count,1,'resume events are coalesced');
app.advance(60_000);app.tick();assert.equal(app.count,2,'visible pages refresh across midnight and without navigation');

// Offline data stays displayed and is refreshed when connectivity returns.
app.win.navigator.onLine=false;app.advance(60_000);app.tick();assert.equal(app.count,2);
app.win.navigator.onLine=true;send(app.win,'online');assert.equal(app.count,3);

// Restoring a page from browser history also refreshes the server payload.
app.advance(60_000);send(app.win,'pageshow');assert.equal(app.count,4);

// Refreshing data preserves React form state; active typing and submissions
// are additionally deferred until the user leaves the field or finishes saving.
for(const active of [{tagName:'INPUT'},{tagName:'TEXTAREA'},{tagName:'SELECT'},{isContentEditable:true}]){
 const count=app.count;app.advance(60_000);app.doc.activeElement=active;app.tick();assert.equal(app.count,count);
 app.doc.activeElement=null;send(app.doc,'focusout');app.flush();assert.equal(app.count,count+1);
}
const beforeBusy=app.count;app.advance(60_000);app.setBusy(true);app.tick();assert.equal(app.count,beforeBusy);
app.setBusy(false);app.tick();assert.equal(app.count,beforeBusy+1);

// No refreshes or timers survive a route unmount, including a pending blur.
app.advance(60_000);app.doc.activeElement={tagName:'INPUT'};app.tick();
app.doc.activeElement=null;send(app.doc,'focusout');const beforeStop=app.count;app.stop();assert.equal(app.timers,0);
app.advance(60_000);for(const event of ['focus','pageshow','online'])send(app.win,event);
send(app.doc,'visibilitychange');send(app.doc,'focusout');app.tick();app.flush();assert.equal(app.count,beforeStop);
console.log('Admin resume, midnight polling, history restore, reconnect, edit deferral and cleanup passed.');
