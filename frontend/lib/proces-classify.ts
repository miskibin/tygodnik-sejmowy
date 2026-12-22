import type { ProcessSummary } from "@/lib/db/threads";

// Coarse legislative-phase grouping used by /proces list page.
//
// `sejm`/`senat`/`prezydent` derive from `lastStageType` for in-flight rows.
// `uchwalone` is set externally by the loader for passed rows (closure_date
// known, no live stage). Single source of truth — both the server fetch
// merge and the client filter chip row consume this.
export type ProcesGroupKey = "sejm" | "senat" | "prezydent" | "zakonczone" | "uchwalone";

export function classifyInFlight(p: ProcessSummary): Exclude<ProcesGroupKey, "uchwalone"> {
  const t = p.lastStageType ?? "";
  if (["End", "Rejected", "Withdrawn"].includes(t)) return "zakonczone";
  if (t === "SenatePosition") return "senat";
  if (["ToPresident", "PresidentSignature", "ConstitutionalTribunal"].includes(t)) return "prezydent";
  return "sejm";
}
