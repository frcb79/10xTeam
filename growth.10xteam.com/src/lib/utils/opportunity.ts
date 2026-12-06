import {parseTicketValue,ticketBand} from "./ticket-value.mjs";
export type Currency = "MXN"|"USD";
export type ValueRange = {low:number;high:number|null};
type Economics = {clientValue:string;manualMarketingHours:string;grossMargin:string};
type Inputs = {ticketCurrency?:Currency;currency?:Currency;monthlyLeads?:number|null;conversionPercent?:number|null};
type Scenario={monthlyLeads:number;conversionPercent:number;scenarioConversionPercent:number;upliftPoints:number;additionalSalesMonthly:number;revenueMonthly:ValueRange;revenueAnnual:ValueRange;grossContributionMonthly:ValueRange|null};
export interface OpportunityResult {
 modelVersion:"scenario-v2";
 currency:Currency;
 ticketCurrency:Currency;
 ticket: (ValueRange & {source:"declared_value"|"declared_band"})|null;
 manualHoursWeekly:ValueRange|null;
 status:"ready"|"missing_ticket"|"invalid_ticket"|"currency_mismatch"|"missing_metrics"|"invalid_metrics";
 scenario:Scenario|null;
}
const HOURS:Readonly<Record<string,ValueRange>>=Object.freeze({less_2hrs:{low:0,high:2},"2_5hrs":{low:2,high:5},"5_10hrs":{low:5,high:10},more_10hrs:{low:10,high:null}});
const MARGIN:Readonly<Record<string,ValueRange>>=Object.freeze({under_20:{low:0,high:.2},"20_40":{low:.2,high:.4},"40_60":{low:.4,high:.6},over_60:{low:.6,high:1}});
const get=(record:Readonly<Record<string,ValueRange>>,key:string):ValueRange|null=>Object.hasOwn(record,key)?{...record[key]}:null;
const scale=(v:ValueRange,n:number):ValueRange=>({low:v.low*n,high:n===0?0:v.high===null?null:v.high*n});
const currencyCode=(v:unknown):v is Currency=>v==="MXN"||v==="USD";
export function calculateOpportunity(economics:Economics|null,step2PriceRange?:string|null,options:Inputs={}):OpportunityResult|null{
 if(!economics)return null;
 // Historical forms explicitly labeled the ticket in MXN. Never infer USD from language.
 const ticketCurrency=options.ticketCurrency??"MXN",currency=options.currency??ticketCurrency;
 if(!currencyCode(currency)||!currencyCode(ticketCurrency))return null;
 const exact=typeof economics.clientValue==="string"&&economics.clientValue.trim()!=="";
 const value=typeof economics.clientValue!=="string"?null:exact?parseTicketValue(economics.clientValue):ticketBand(step2PriceRange);
 const ticket=value?{...value,source:exact?"declared_value" as const:"declared_band" as const}:null;
 const result:OpportunityResult={modelVersion:"scenario-v2",currency,ticketCurrency,ticket,manualHoursWeekly:get(HOURS,economics.manualMarketingHours),status:"missing_metrics",scenario:null};
 if(!ticket)return {...result,status:exact?"invalid_ticket":"missing_ticket"};
 if(currency!==ticketCurrency)return {...result,status:"currency_mismatch"};
 const leads=options.monthlyLeads,conversion=options.conversionPercent;
 if(leads==null||conversion==null)return result;
 if(!Number.isSafeInteger(leads)||leads<0||leads>1e7||!Number.isFinite(conversion)||conversion<0||conversion>100)return {...result,status:"invalid_metrics"};
 // Illustrative +2 percentage points, not observed improvement or a product promise.
 // Constant lead volume; no separate lost-lead or growth bucket, no double counting.
 const uplift=Math.min(2,100-conversion),additional=leads*uplift/100;
 const revenueMonthly=scale(ticket,additional),margin=get(MARGIN,economics.grossMargin);
 const grossContributionMonthly=margin?{low:revenueMonthly.low*margin.low,high:revenueMonthly.high===null?null:revenueMonthly.high*(margin.high??1)}:null;
 return {...result,status:"ready",scenario:{monthlyLeads:leads,conversionPercent:conversion,scenarioConversionPercent:conversion+uplift,upliftPoints:uplift,additionalSalesMonthly:additional,revenueMonthly,revenueAnnual:scale(revenueMonthly,12),grossContributionMonthly}};
}
export function formatCurrency(value:number|null|undefined,currency:Currency="MXN",lang:"es"|"en"="es"):string{
 if(typeof value!=="number"||!Number.isFinite(value)||!currencyCode(currency))return lang==="en"?"Pending":"Pendiente";
 return new Intl.NumberFormat(lang==="en"?"en-US":"es-MX",{style:"currency",currency,currencyDisplay:"code",maximumFractionDigits:2}).format(value);
}
export function formatMoneyRange(range:ValueRange|null|undefined,currency:Currency,lang:"es"|"en"="es"):string{
 if(!range)return lang==="en"?"Pending":"Pendiente";
 const low=formatCurrency(range.low,currency,lang);
 return range.high===null?(lang==="en"?"At least ":"Desde ")+low:range.low===range.high?low:low+" – "+formatCurrency(range.high,currency,lang);
}
export function formatHoursRange(range:ValueRange|null|undefined,lang:"es"|"en"="es"):string{
 if(!range)return lang==="en"?"Pending":"Pendiente";
 return (range.high===null?(lang==="en"?"At least ":"Desde ")+range.low:range.low===range.high?String(range.low):range.low+"–"+range.high)+(lang==="en"?" h/week":" h/semana");
}
