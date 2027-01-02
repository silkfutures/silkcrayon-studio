import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {validDate,addDays,monthBounds,weekdayMonday,weekStart,viewHref,titleFor,rangeFor,shiftAnchor} from '../lib/calendarView.js';

// The January 2 calendar legitimately begins on December 28. Label the full
// range so a Monday week heading cannot be mistaken for the current date.
assert.equal(weekStart('2027-01-02'),'2026-12-28');
const week=rangeFor('week','2027-01-02');
assert.deepEqual(week,{start:'2026-12-28',end:'2027-01-03',days:7,navStep:7});
assert.equal(titleFor('week','2027-01-02',week.start,week.end),'Mon 28th Dec 2026 – Sun 3rd Jan 2027');
assert.deepEqual(rangeFor('week','2027-01-04'),{start:'2027-01-04',end:'2027-01-10',days:7,navStep:7});
assert.equal(weekdayMonday('2027-01-03'),6);
assert.equal(weekdayMonday('2027-01-04'),0);

// Today and unpinned view changes must resolve today's UK date on the server,
// while deliberate date navigation must keep the chosen date.
assert.equal(viewHref('week'),'/admin/calendar?view=week');
assert.equal(viewHref('month',null),'/admin/calendar?view=month');
assert.equal(viewHref('agenda','2026-12-28'),'/admin/calendar?view=agenda&date=2026-12-28');
assert.equal(shiftAnchor('week','2026-12-28',1),'2027-01-04');
assert.equal(shiftAnchor('week','2027-01-04',-1),'2026-12-28');
assert.equal(shiftAnchor('month','2026-12-31',1),'2027-01-28');
assert.equal(shiftAnchor('month','2027-01-31',1),'2027-02-28');
assert.equal(shiftAnchor('agenda','2026-12-28',1),'2027-01-11');
assert.deepEqual(rangeFor('agenda','2026-12-28'),{start:'2026-12-28',end:'2027-01-10',days:14,navStep:14});
assert.equal(titleFor('month','2027-01-02'),'January 2027');
assert.deepEqual(monthBounds('2028-02-29'),{start:'2028-02-01',end:'2028-02-29',days:29,ym:'2028-02'});
assert.equal(monthBounds('2027-02-01').days,28);

// Bad date query values must fall back to today rather than overflowing into a
// different month or crashing when the calendar calculates its range.
for(const date of ['2026-12-28','2027-01-02','2028-02-29','2000-02-29'])assert.equal(validDate(date),true,date);
for(const date of [null,undefined,'','2027-1-2','2027-02-29','2027-02-30','2027-04-31','2027-13-01','2027-00-01','2027-01-00','2027-01-32','2027-99-99','2027-01-02T00:00:00Z',['2027-01-02']])assert.equal(validDate(date),false,String(date));

// Date-only calendar arithmetic stays stable across UK summer-time changes
// and when an engineer or owner opens the app from another timezone.
const source=`import {addDays,weekStart,rangeFor} from './lib/calendarView.js'; console.log(JSON.stringify([addDays('2027-03-27',1),addDays('2027-03-28',1),addDays('2027-10-30',1),addDays('2027-10-31',1),weekStart('2027-01-02'),rangeFor('week','2027-01-02')]));`;
const expected=['2027-03-28','2027-03-29','2027-10-31','2027-11-01','2026-12-28',week];
for(const TZ of ['Europe/London','Asia/Ho_Chi_Minh','America/Los_Angeles']){
 const output=execFileSync(process.execPath,['--input-type=module','-e',source],{cwd:new URL('..',import.meta.url),env:{...process.env,TZ},encoding:'utf8'});
 assert.deepEqual(JSON.parse(output),expected,TZ);
}
console.log('Calendar current-date URLs, week/year labels, date validation and timezone arithmetic passed.');
