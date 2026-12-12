// Local proof of concept. Not connected to a route, session, database or provider.
// confirmedPaths is a TRUSTED server-side projection of explicit user confirmations.
// Never populate it from an untrusted request or infer confirmation from a default value.
const profiles={b2b:'B2B',b2c:'B2C',mixed:'Mixed',freelancer:'Freelancer'};
const channels={whatsapp:'whatsapp',linkedin:'linkedin',instagram:'social',facebook:'social',email:'email',youtube:'social',tiktok:'social',twitter:'social',custom:'other'};
const member=(v,arr,fallback='unknown')=>arr.includes(v)?v:fallback;
const clean=(v,max)=>typeof v==='string'&&v.trim()&&v.trim().length<=max?v.trim():null;
export function buildIntake({answers={},review={},adaptation={},websiteUrl=null,locale='es',confirmedPaths=[]}={}) {
  const confirmed=new Set(confirmedPaths);
  const read=(path,value)=>confirmed.has(path)?value:undefined;
  const a=answers.step2??{},b=answers.step3_b2b??{},c=answers.step3_b2c??{};
  const name=clean(read('step2.businessName',a.businessName),160);
  const offer=clean(read('step2.oneLiner',a.oneLiner),500);
  if(!name||!offer)return {status:'needs_minimum',missing:[!name?'businessName':null,!offer?'offer.description':null].filter(Boolean),intake:null};
  const industry=clean(read('step2.industry',a.industry),120);
  const profile=Object.hasOwn(profiles,read('step2.icpType',a.icpType))?profiles[a.icpType]:'unknown';
  // Individual segment descriptions are never inferred from unconfirmed defaults.
  const b2b=clean(read('step3_b2b.targetIndustry',b.targetIndustry),500);
  const b2c=clean(read('adaptation.b2cDescription',adaptation.b2cDescription),500);
  const segments=profile==='Mixed'?[{kind:'B2B',description:b2b},{kind:'B2C',description:b2c}]:[];
  const description=profile==='B2B'?b2b:profile==='B2C'?b2c:null;
  const motivation=profile==='B2B'?clean(read('step3_b2b.mainPain',b.mainPain),500):profile==='B2C'?clean(read('step3_b2c.mainPain',c.mainPain),500):null;
  const goal=member(read('review.goal',review.goal),['leads','sales','appointments','retention','mixed']);
  const rawObstacle=read('review.bottleneck',review.bottleneck);
  const explicitObstacle=read('adaptation.obstacle',adaptation.obstacle);
  const obstacle=member(explicitObstacle??(rawObstacle==='closing'?'conversion':rawObstacle),['demand','followup','conversion','qualification','capacity','mixed_journey','other']);
  const active=read('step5.activeChannels',answers.step5?.activeChannels);
  const mapped=Array.isArray(active)?[...new Set(active.map(x=>Object.hasOwn(channels,x?.channel)?channels[x.channel]:null).filter(Boolean))]:null;
  const handling=member(read('adaptation.handling',adaptation.handling),['manual','automated','hybrid']);
  let url=null;const supplied=clean(read('websiteUrl',websiteUrl),2048);
  if(supplied){try{const u=new URL(supplied);if(/^https?:$/.test(u.protocol)&&!u.username&&!u.password&&/^https?:\/\//.test(supplied))url=supplied;}catch{}}
  return {status:'intake_candidate',intake:{schemaVersion:'dv-intake/0.1',locale:locale==='en'?'en':'es',businessName:name,websiteUrl:url,answers:{offer:{description:offer,industry:industry==='otro'||industry==='unknown'?null:industry},buyer:{profile,description,segments},motivation,goal,obstacle,channels:mapped,handling}}};
}
