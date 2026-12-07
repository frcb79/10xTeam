// Strict whole-input monetary parser. No currency conversion or extracting digit fragments.
const MAX=1e9;
function amount(raw){
 const s=raw.trim().replace(/^\$\s*/, '');
 let normalized;
 if(/^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d{1,2})?$/.test(s))normalized=s.replace(/,/g,'');
 else if(/^(?:\d+|\d{1,3}(?:\.\d{3})+),\d{1,2}$/.test(s))normalized=s.replace(/\./g,'').replace(',','.');
 else return null;
 const n=Number(normalized);return Number.isFinite(n)&&n>=0&&n<=MAX?n:null;
}
export function parseTicketValue(value){
 if(typeof value!=='string'||value.length>100)return null;
 const parts=value.trim().split(/\s*[-–—]\s*/);
 if(parts.length<1||parts.length>2)return null;
 const low=amount(parts[0]),high=parts.length===2?amount(parts[1]):low;
 if(low===null||high===null||high<low)return null;
 return {low,high};
}
const bands=Object.freeze({'0_500':[0,500],'500_3000':[500,3000],'3000_10000':[3000,10000],'10000_50000':[10000,50000],'50000_plus':[50000,null]});
export function ticketBand(value){
 if(typeof value!=='string'||!Object.hasOwn(bands,value))return null;
 const [low,high]=bands[value];return {low,high};
}
export function validTicketInput(value,band){
 return typeof value==='string'&&(value.trim()?parseTicketValue(value)!==null:ticketBand(band)!==null);
}

// Only the explicit pending sentinel permits an empty ticket with no band.
// Arbitrary band names or malformed explicit values are still rejected.
export function validAdmissionTicketInput(value,band){
 return validTicketInput(value,band)||(typeof value==='string'&&!value.trim()&&band==='unknown');
}
