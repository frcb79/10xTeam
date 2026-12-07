import type {SaleType} from "@/types/wizard.types";

// Only direct semantic equivalents. Revenue billing cadence is not the
// same as renewal cadence; never infer the latter or copy estimated margin.
export function saleTypeFromRevenueModel(value:string|undefined):SaleType|""{
 switch(value){
  case "venta_unica":return "one_time";
  case "recurrente_mensual":return "monthly_recurring";
  case "recurrente_anual":return "annual_recurring";
  default:return "";
 }
}
