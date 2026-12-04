import { redirect } from "next/navigation";
import { PreIcpValueScreen } from "@/components/wizard/PreIcpValueScreen";
import { commercialContextHref } from "@/lib/trial/commercial-context";

export default async function WizardIndexPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const query = await searchParams;
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (typeof value === "string") params.set(key, value);
  }
  // Commercial arrivals should not be routed back through the legacy pre-ICP
  // screen, whose activation claims are not yet certified.
  if (params.get("early_access") === "1") {
    redirect(commercialContextHref("/wizard/step/1", params.toString()));
  }
  return <PreIcpValueScreen />;
}
