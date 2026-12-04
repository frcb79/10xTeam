import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

export const COMMERCIAL_RECEIPT_COOKIE = "growth_commercial_preview_v1";
const TTL = 30 * 60;
                                                                       
                                                                                                         

function key() {
  if (process.env.VERCEL_ENV !== "preview") return null;
  const secret = process.env.TEAM_SESSION_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!secret) return null;
  return createHmac("sha256", secret).update("10xteam/commercial-preview-receipt/v1:"+(process.env.VERCEL_URL ?? "preview")).digest();
}
function mac(k       , label       , value       ) {return createHmac("sha256",k).update(label+"\0"+value).digest("base64url");}
function equal(a       ,b       ) {
  const x=Buffer.from(a), y=Buffer.from(b);
  return x.length===y.length && timingSafeEqual(x,y);
}
const emailTag=(k       ,email       )=>mac(k,"email",email.trim().toLowerCase());
export function issuePreviewReceipt(c        , now=Date.now()) {
  const k=key();
  if(!k) return null;
  const p        ={v:1,nonce:randomBytes(32).toString("base64url"),emailTag:emailTag(k,c.email),plan:c.plan,intent:c.intent,lang:c.lang,exp:Math.floor(now/1000)+TTL};
  const body=Buffer.from(JSON.stringify(p)).toString("base64url");
  return body+"."+mac(k,"receipt",body);
}
export function verifyPreviewReceipt(token                 ,now=Date.now())              {
  const k=key();
  if(!k||!token||token.length>1024) return null;
  const parts=token.split(".");
  if(parts.length!==2||!equal(parts[1],mac(k,"receipt",parts[0]))) return null;
  try {
    const p=JSON.parse(Buffer.from(parts[0],"base64url").toString("utf8"))           ;
    const current=Math.floor(now/1000);
    if(p.v!==1||!Number.isInteger(p.exp)||p.exp<=current||p.exp>current+TTL||!/^[A-Za-z0-9_-]{43}$/.test(p.nonce)||!/^[A-Za-z0-9_-]{43}$/.test(p.emailTag)||!["growth","scale",""].includes(p.plan)||!["growth","scale","multi","solo","neutral"].includes(p.intent)||!["es","en"].includes(p.lang))return null;
    return p;
  } catch {return null;}
}
export function receiptMatchesEmail(receipt        ,email       ) {
  const k=key();
  return Boolean(k&&equal(receipt.emailTag,emailTag(k,email)));
}
export const receiptCookieOptions={httpOnly:true,secure:true,sameSite:"strict"         ,path:"/api/wizard/commercial-draft",maxAge:TTL};
