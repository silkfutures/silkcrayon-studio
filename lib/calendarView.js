import {formatUkDate,formatUkMonth} from './dates.js';

export function validDate(value){
 if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value))return false;
 const date=new Date(`${value}T12:00:00Z`);
 return Number.isFinite(date.getTime())&&date.toISOString().slice(0,10)===value;
}
export function addDays(dateStr,days){const d=new Date(`${dateStr}T12:00:00Z`);d.setUTCDate(d.getUTCDate()+days);return d.toISOString().slice(0,10)}
export function monthBounds(dateStr){const ym=dateStr.slice(0,7),[y,m]=ym.split('-').map(Number),last=new Date(Date.UTC(y,m,0)).getUTCDate();return {start:`${ym}-01`,end:`${ym}-${String(last).padStart(2,'0')}`,days:last,ym}}
export function weekdayMonday(date){const d=new Date(`${date}T12:00:00Z`).getUTCDay();return (d+6)%7}
export function weekStart(date){return addDays(date,-weekdayMonday(date))}
export function viewHref(view,date){return `/admin/calendar?view=${view}${date==null?'':`&date=${date}`}`}
export function titleFor(view,anchor,start,end){
 if(view==='month')return formatUkMonth(anchor.slice(0,7));
 return `${formatUkDate(start,{short:true,year:true})} – ${formatUkDate(end,{short:true,year:true})}`;
}
export function rangeFor(view,anchor){
 if(view==='month'){const m=monthBounds(anchor);return {...m,navStep:'month'}}
 if(view==='agenda')return {start:anchor,end:addDays(anchor,13),days:14,navStep:14};
 const start=weekStart(anchor);return {start,end:addDays(start,6),days:7,navStep:7};
}
export function shiftAnchor(view,anchor,dir){
 if(view==='month'){const [y,m]=anchor.slice(0,7).split('-').map(Number),day=Math.min(Number(anchor.slice(8,10)),28),d=new Date(Date.UTC(y,m-1+dir,day));return d.toISOString().slice(0,10)}
 return addDays(anchor,(view==='agenda'?14:7)*dir);
}
