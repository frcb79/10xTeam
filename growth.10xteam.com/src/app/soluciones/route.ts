import { renderCommercialPage } from "../growth-site/commercial-render";
export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export async function GET(request:Request){ return renderCommercialPage(request,"soluciones"); }
