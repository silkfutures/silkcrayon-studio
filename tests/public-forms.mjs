import assert from 'node:assert/strict';
import fs from 'node:fs';
import {issueFormToken,validFormToken} from '../lib/formToken.js';
import {looksLikeObviousSpam} from '../lib/leadSpam.js';
process.env.FORM_SECURITY_SECRET='local-test-secret';
const now=Date.now();const token=issueFormToken(now-2000);
assert(validFormToken(token,now));
for(const bad of ['',token+'x',issueFormToken(now),issueFormToken(now+5000),issueFormToken(now-7200001),token.replace(/^./,'0')])assert(!validFormToken(bad,now));
const source=fs.readFileSync(new URL('../lib/publicFormGuard.js',import.meta.url),'utf8').replace(/^import .*;\n/gm,'');
let calls=[];let permit=true;let unavailable=false;const seen=new Set();
const rateLimit=async(req,opts)=>{calls.push(opts);if(unavailable)throw Error('offline');if(!permit)return false;if(opts.scope==='public-form-token'){if(seen.has(opts.identity))return false;seen.add(opts.identity)}return true};
const NextResponse={json:(body,{status=200}={})=>({body,status})};
const fn=new Function('NextResponse','validFormToken','rateLimit','looksLikeObviousSpam',source.replace('export async function','async function')+';return publicFormGuard');
const guard=fn(NextResponse,validFormToken,rateLimit,looksLikeObviousSpam);
const req={url:'https://silkcrayon.com/api/artist-support',headers:new Headers({origin:'https://silkcrayon.com'})};
const fresh=()=>({form_token:issueFormToken(Date.now()-2000),email:'artist@example.com',fullName:'Nathan Misra',goals:'I want to release my first single',blockers:'I need help planning the release'});
const good=fresh();assert.equal(await guard(req,good,{lead:true}),null);assert.equal((await guard(req,good)).status,409);
assert(calls.some(x=>x.scope==='public-form-ip'&&!x.identity));assert(calls.some(x=>x.scope==='public-form-email'&&x.identityOnly));
for(const patch of [{website:'spam'},{form_token:''},{email:'bad'},{goals:'x'.repeat(6001)}])assert.equal((await guard(req,{...fresh(),...patch})).status,400);
const spam={...fresh(),fullName:'KQDNyJTSbvqnMhOxaDv',artistName:'Jbaumgfq',email:'ja.c.o.ru.f74.5@gmail.com',goals:'nYOWeWeabUeBWjimQjPFvUf'};assert.equal((await guard(req,spam,{lead:true})).status,400);
const salesPitch="Hi Silkcrayon Studios team, You are reading this in your own contact form inbox, and that is the whole idea. We send a company's offer through the contact forms on its target customers' websites, so it lands in an inbox someone actually reads. In December our own campaigns sent 68,000 of these, and 71 companies wrote back asking for details or a sample. If you sell to other businesses, I will run 500 for you free. You tell me who you sell to, we find the companies and send your message, and the replies go straight to your inbox. Want me to set it up? Dan Coldmy.com";
for(const project_details of [salesPitch,
 'We can submit your offer through the contact forms of 2,000 companies. Want us to run a free trial?',
 'WE WILL SEND YOUR OFFER VIA CONTACT-FORMS TO TARGET COMPANIES. Want us to run a free trial?'
]){
 const body={...fresh(),full_name:'Dan Hoky',email:'dan@outreach.example',project_details};
 const before=calls.length;
 assert.equal((await guard(req,body,{lead:true})).status,400,'contact-form sales pitches must be rejected');
 assert.equal(calls.length,before,'sales spam must stop before consuming rate-limit tokens');
}
for(const email of ['dan@coldmy.com','DAN@COLDMY.COM','dan@mail.coldmy.com'])assert(looksLikeObviousSpam({full_name:'Dan Hoky',email,project_details:'Hello studio team.'}));
for(const email of ['artist@notcoldmy.com','artist@coldmy.com.example'])assert(!looksLikeObviousSpam({full_name:'Alex Smith',email,project_details:'I need to record a song.'}));
for(const project_details of [
 'I run a marketing agency and need to record a voiceover for a campaign.',
 'We are producing 500 training clips for sales teams; please quote for recording.',
 'I want to book a podcast about cold outreach and lead generation.',
 'I am having trouble sending a message through your contact form. I need a recording session.',
 'I want to send my podcast to 500 companies for free and need a voiceover recording.',
 'We send a monthly podcast to our target customers and need help recording the next episode.',
 'We can record your offer as a voiceover for a marketing campaign. Can we hire the studio?',
 'We submitted a campaign voiceover brief through the contact form last week. Can we book a session?',
 'We send you our marketing campaign brief via your contact form. I am enquiring for your business voiceover recording service.',
 'We run a monthly podcast and I sent a message through the contact form about recording our campaign. Is your company available?'
])assert.equal(await guard(req,{...fresh(),project_details},{lead:true}),null,`legitimate enquiry rejected: ${project_details}`);
// Exercise the actual enquiry handler: rejected pitches must never create a
// lead, CRM entry or call-prep task, or send an owner notification.
const enquirySource=fs.readFileSync(new URL('../app/api/enquiries/route.js',import.meta.url),'utf8').replace(/^import .*;\n/gm,'').replace('export async function','async function');
let sideEffects=0;
const unexpected=()=>{sideEffects++;throw Error('Rejected spam reached a side effect')};
const enquiryPost=new Function('publicFormGuard','NextResponse','getAdminDb','ownerEmails','sendEmail','rateLimit','after','ensureCallPrep',enquirySource+';return POST')(guard,NextResponse,unexpected,unexpected,unexpected,rateLimit,unexpected,unexpected);
const blockedBody={...fresh(),full_name:'Dan Hoky',email:'dan@outreach.example',enquiry_type:'general',project_details:salesPitch};
assert.equal((await enquiryPost({...req,clone:()=>({json:async()=>blockedBody}),json:async()=>blockedBody})).status,400);
assert.equal(sideEffects,0,'rejected spam must not create records, schedule work or send email');
assert.equal((await guard({...req,headers:new Headers({origin:'https://spam.example'})},fresh())).status,403);
permit=false;assert.equal((await guard(req,fresh())).status,429);permit=true;
unavailable=true;assert.equal((await guard(req,fresh())).status,503);
for(const route of ['enquiries','artist-support','mix-requests','checkout','store/checkout','marketing/signup','customer/access'])assert(fs.readFileSync(new URL(`../app/api/${route}/route.js`,import.meta.url),'utf8').includes('await publicFormGuard('));
console.log('Public form security tests passed: legitimate submissions, screenshot spam, forged/expired tokens, replay, cross-site, limits and outage.');
