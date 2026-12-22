import type { Seat } from "@/lib/db/voting";

export const VOTE_LABEL: Record<Seat["vote"], string> = {
  YES: "za", NO: "przeciw", ABSTAIN: "wstrzymanie się", ABSENT: "nie głosował(a)", EXCUSED: "nie głosował(a)",
};

/** Everyday names: official ones ("Klub Parlamentarny Koalicja Obywatelska - Platforma…") run to three lines. */
const NAMES: Record<string, string> = {
  KO: "Koalicja Obywatelska", PiS: "Prawo i Sprawiedliwość", "PSL-TD": "PSL", Polska2050: "Polska 2050",
  Konfederacja_KP: "Konfederacja Korony Polskiej", Demokracja: "Demokracja Bezpośrednia", RozwojPlus: "Rozwój Plus", "niez.": "Niezrzeszeni",
};

export function clubLabel(ref: string): string {
  return NAMES[ref] ?? ref;
}
