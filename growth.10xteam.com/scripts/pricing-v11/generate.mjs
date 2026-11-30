import { generatePricingPages } from "./generate-pricing.mjs";
import { generateComparatorPages } from "./generate-comparator.mjs";
import { runAudit } from "./audit-v11.mjs";

generatePricingPages();
generateComparatorPages();
runAudit();
