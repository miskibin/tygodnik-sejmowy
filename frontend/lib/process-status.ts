import type { ProcessPhase, ProcessStatusRow } from "@/lib/db/process-directory";

export const PHASE_LABEL: Record<ProcessPhase, string> = {
  sejm: "W Sejmie",
  senate: "W Senacie",
  president: "U prezydenta",
  done: "Zakończone",
  closed: "Odrzucone i wycofane",
};

export function phaseTone(phase: ProcessPhase): "positive" | "negative" | "waiting" | "neutral" {
  return phase === "done" ? "positive" : phase === "closed" ? "negative" : "waiting";
}

export function idleText(row: Pick<ProcessStatusRow, "stalled" | "idle_days">): string | null {
  if (!row.stalled || row.idle_days == null) return null;
  const months = Math.floor(row.idle_days / 30.4);
  if (months < 12) return `bez ruchu od ${months} miesięcy`;
  const years = Math.floor(months / 12);
  return years === 1 ? "bez ruchu od ponad roku" : "bez ruchu od ponad 2 lat";
}

const AUTHOR: Record<string, string> = {
  rzad: "Projekt rządowy", prezydent: "Projekt prezydencki", klub_poselski: "Projekt poselski",
  senat: "Projekt senacki", komisja: "Projekt komisyjny", prezydium: "Projekt Prezydium Sejmu",
  obywatele: "Projekt obywatelski",
};

/** The official title names the author even when the enriched field is empty. */
export function authorLabel(row: Pick<ProcessStatusRow, "sponsor_authority" | "title">): string | null {
  const known = row.sponsor_authority ? AUTHOR[row.sponsor_authority] : null;
  if (known) return known;
  const match = /^(rządowy|poselski|senacki|obywatelski|komisyjny)\s+projekt/i.exec(row.title);
  if (match) return `Projekt ${match[1].toLocaleLowerCase("pl")}`;
  return /^Przedstawiony przez Prezydenta/i.test(row.title) ? "Projekt prezydencki" : null;
}

const NEXT_STEP: Record<string, string> = {
  "Wpłynęło do Sejmu": "Następny krok: marszałek kieruje projekt do pierwszego czytania.",
  "Czeka na pierwsze czytanie": "Następny krok: pierwsze czytanie, czyli pierwsza debata nad projektem.",
  "W komisji": "Następny krok: sprawozdanie komisji, a po nim dalsze czytania w Sejmie.",
  "W trakcie czytań w Sejmie": "Następny krok: dokończenie czytań i głosowanie nad całością projektu.",
  "Uchwalona przez Sejm, czeka na Senat": "Senat może przyjąć ustawę, wprowadzić poprawki albo ją odrzucić. Zwykle ma na to 30 dni.",
  "Po stanowisku Senatu": "Jeśli Senat zgłosił poprawki albo odrzucił ustawę, głosuje nad tym jeszcze Sejm.",
  "Po Senacie, przed decyzją prezydenta": "Następny krok: ustawa trafia do prezydenta.",
  "Przekazana prezydentowi": "Prezydent zwykle ma 21 dni, żeby ustawę podpisać, zawetować albo skierować do Trybunału Konstytucyjnego.",
  "Weto prezydenta": "Sejm może odrzucić weto większością trzech piątych głosów. Bez tego ustawa nie wejdzie w życie.",
  "W Trybunale Konstytucyjnym": "O dalszych losach ustawy zdecyduje wyrok Trybunału Konstytucyjnego.",
  "Podpisana, czeka na ogłoszenie": "Następny krok: publikacja w Dzienniku Ustaw.",
};

/** What usually happens next to a bill; not a prediction of date or outcome. */
export function nextStep(row: Pick<ProcessStatusRow, "kind" | "status_label">): string | null {
  return row.kind === "bill" ? NEXT_STEP[row.status_label] ?? null : null;
}
