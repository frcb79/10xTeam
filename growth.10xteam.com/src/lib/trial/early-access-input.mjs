// Shared contract for the existing commercial form; no database or network.
export class IntakeError extends Error {
  constructor(status, code) { super(code); this.status = status; }
}
const reject = (status,code) => { throw new IntakeError(status,code); };
const fields = new Set(['name','company','email','phone','plan','intent','lang','consent']);
export async function readEarlyAccess(request) {
  if (request.headers.get('origin') !== new URL(request.url).origin) reject(403,'origin_denied');
  if (request.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/json') reject(415,'json_required');
  const max=8192;
  const reader=request.body?.getReader();
  if(!reader) reject(400,'invalid_body');
  const chunks=[];let length=0;
  try {
    while(true) {
      const {done,value}=await reader.read(); if(done)break;
      length+=value.byteLength;
      if(length>max){await reader.cancel();reject(413,'too_large');}
      chunks.push(value);
    }
  }finally{reader.releaseLock();}
  let body;
  try{body=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(chunks)));}catch{reject(400,'invalid_body');}
  if(!body||typeof body!=='object'||Array.isArray(body)||Object.keys(body).some(k=>!fields.has(k)))reject(400,'invalid_body');
  if(body.consent!==true)reject(400,'consent_required');
  const str=(key,max,required=true)=>{
    const value=body[key]; if(!required&&(value===null||value===undefined))return '';
    if(typeof value!=='string')reject(400,'invalid_fields');
    const v=value.trim();if(v.length>max||(required&&!v)||/[\u0000-\u001f\u007f]/.test(v))reject(400,'invalid_fields');return v;
  };
  const name=str('name',160),company=str('company',200),email=str('email',200).toLowerCase(),phone=str('phone',40,false);
  // Syntax only: do not infer mailbox ownership, provider or deliverability.
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))reject(400,'invalid_email');
  const plan=body.plan??'',intent=body.intent??'neutral',lang=body.lang??'es';
  if(!['growth','scale',''].includes(plan)||!['growth','scale','multi','solo','neutral'].includes(intent)||!['es','en'].includes(lang))reject(400,'invalid_context');
  return {name,company,email,phone,plan,intent,lang};
}
