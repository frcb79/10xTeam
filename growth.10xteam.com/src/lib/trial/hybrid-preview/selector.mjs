// Candidate, offline. Only use with server-derived P1.1 context and validated intake.
import data from './archetype-proposals.json' with {type:'json'};
export function proposeArchetype(context,intake){
 const a=intake?.answers, locale=intake?.locale;
 if(!a||!['es','en'].includes(locale)||context?.offerSufficiency?.sufficient!==true||!Array.isArray(context.contradictionsDetected)||context.contradictionsDetected.length||['ambiguous_industry_clarification','insufficient_offer_orientation'].includes(context.sectorId))return [];
 const ref=Object.entries(data.archetypes).find(([,sectors])=>sectors.includes(context.sectorId))?.[0];
 if(!ref)return [];
 const profile=a.buyer?.profile;
 // Mixed only admits two specialized tracks when both segment descriptions are present.
 const segment=k=>Array.isArray(a.buyer?.segments)&&a.buyer.segments.some(s=>s.kind===k&&typeof s.description==='string'&&s.description.trim());
 const matches=r=>r.profile==='any'||(r.profile==='consumer'&&(profile==='B2C'||profile==='Mixed'&&segment('B2C')))||(r.profile==='business'&&(profile==='B2B'||profile==='Mixed'&&segment('B2B')));
 const candidates=data.rows.filter(r=>r.ref===ref&&matches(r)&&!(a.obstacle==='capacity'&&r.demand));
 // No AI, no activation, no automatic plan recommendations. Historical inclusion is not entitlement.
 return candidates.map(r=>({key:r.key,title:r.title[locale],example:r.action[locale],dependencies:r.dependency[locale],indicator:r.kpi[locale],status:'proposal_to_validate',condition:r.condition,capacityCaution:a.obstacle==='capacity',capabilityIds:r.ids.slice(),historicalConditions:r.ids.map(id=>({id,growth:data.capabilities[id].growth,scale:data.capabilities[id].scale,certification:'not_run',availabilityVerified:false,active:false})),activationAllowed:false,classificationProvenance:context.classificationProvenance??'unknown'}));
}
