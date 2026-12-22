const TZ = "Europe/Warsaw";

/** "18 grudnia 2026" */
export function fullDatePl(iso: string | null | undefined): string {
  if (!iso) return "";
  return new Date(iso).toLocaleDateString("pl-PL", { timeZone: TZ, day: "numeric", month: "long", year: "numeric" });
}

/** Vote timestamps hold Warsaw time labelled as UTC, so late-evening votes
 *  would jump to the next day if converted again. */
export function voteDatePl(iso: string): string {
  return fullDatePl(iso.slice(0, 10));
}

/** "17–18 grudnia 2026", "30 listopada – 2 grudnia 2026" */
export function dateRangePl(first: string | null | undefined, last: string | null | undefined): string {
  if (!first) return "";
  if (!last || last.slice(0, 10) === first.slice(0, 10)) return fullDatePl(first);
  const sameMonth = first.slice(0, 7) === last.slice(0, 7);
  const sameYear = first.slice(0, 4) === last.slice(0, 4);
  if (sameMonth) return `${Number(first.slice(8, 10))}–${fullDatePl(last)}`;
  const start = sameYear ? new Date(first).toLocaleDateString("pl-PL", { timeZone: TZ, day: "numeric", month: "long" }) : fullDatePl(first);
  return `${start} – ${fullDatePl(last)}`;
}

export function todayWarsaw(now = new Date()): string {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: TZ }).format(now);
}
