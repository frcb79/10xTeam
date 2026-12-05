import {createHmac} from 'node:crypto';
import {isIP} from 'node:net';
export class AdmissionError extends Error {constructor(status,code){super(code);this.status=status;}}
export const fail=(status,code)=>{throw new AdmissionError(status,code)};
export const unavailable=()=>fail(503,'admission_unavailable');
export const normalize=v=>typeof v==='string'?v.trim().toLowerCase():'';
export const hex=/^[0-9a-f]{64}$/;
export const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function networkBucket(raw){
 if(typeof raw!=='string'||raw!==raw.trim()||raw.includes('%')||!isIP(raw))unavailable();
 if(isIP(raw)===4)return 'v4:'+raw;
 let address=raw.toLowerCase();
 if(address.includes('.')){const last=address.lastIndexOf(':');const o=address.slice(last+1).split('.').map(Number);address=address.slice(0,last+1)+((o[0]<<8)|o[1]).toString(16)+':'+((o[2]<<8)|o[3]).toString(16);}
 const [left,right]=address.split('::'),a=left?left.split(':'):[],b=right?right.split(':'):[];
 const parts=(right===undefined?a:[...a,...Array(8-a.length-b.length).fill('0'),...b]).map(x=>parseInt(x,16));
 if(parts.slice(0,5).every(x=>x===0)&&parts[5]===65535)return 'v4:'+ [parts[6]>>8,parts[6]&255,parts[7]>>8,parts[7]&255].join('.');
 return 'v6/64:'+parts.slice(0,4).map(x=>x.toString(16).padStart(4,'0')).join(':');
}
export function createAdmissionBudget({rpc,key}){
 if(typeof rpc!=='function'||!hex.test(key??''))unavailable();
 const tag=(kind,value)=>createHmac('sha256',Buffer.from(key,'hex')).update('10xteam/growth-admission-budget/v2\0'+kind+'\0'+value).digest('hex');
 return async(op,id)=>{
  let primary,secondary;
  if(['registration','verify'].includes(op)){primary=networkBucket(id.trustedIp);secondary=normalize(id.email);if(secondary.length>200||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(secondary)||/[\x00-\x1f\x7f]/.test(secondary))unavailable();}
  else if(['save','recover'].includes(op)&&uuid.test(id.leadId??'')&&hex.test(id.sessionHash??'')){primary=id.leadId.toLowerCase();secondary=id.sessionHash;}else unavailable();
  let r;try{r=await rpc('growth_reserve_admission_budget',{p_operation:op,p_primary:tag(op+':primary',primary),p_secondary:tag(op+':secondary',secondary)});}catch{unavailable();}
  if(r?.error||typeof r?.data!=='boolean')unavailable();
  if(!r.data)fail(429,'too_many_requests');return true;
 };
}
