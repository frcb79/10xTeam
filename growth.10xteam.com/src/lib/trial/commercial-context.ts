// Commercial context is navigation metadata, never proof of contract or entitlement.
export function commercialContextHref(path: string, search: string): string {
  const input = new URLSearchParams(search);
  if (input.get("early_access") !== "1") return path;
  const next = new URL(path, "https://internal.invalid");
  if (next.origin !== "https://internal.invalid") return path;
  next.searchParams.set("early_access","1");
  const plan=input.get("plan"), intent=input.get("intent"), lang=input.get("lang");
  if(plan==="growth"||plan==="scale")next.searchParams.set("plan",plan);
  if(intent && ["growth","scale","multi","solo","neutral"].includes(intent))next.searchParams.set("intent",intent);
  if(lang==="es"||lang==="en")next.searchParams.set("lang",lang);
  return next.pathname+next.search+next.hash;
}
export function currentCommercialHref(path:string):string {
  return commercialContextHref(path,typeof window==="undefined"?"":window.location.search);
}
