import { renderCommercialPage } from "./commercial-render";
export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export async function GET(request:Request){ return renderCommercialPage(request,"growth"); }
