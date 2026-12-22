export type FtsKind = "print" | "promise" | "statement" | "voting" | "committee" | "mp";
export type FtsScope = FtsKind | "all";

export type FtsHit = {
  kind: FtsKind;
  id: string;
  label: string;
  /** Matching fragment, with <mark> around the matched words. */
  headline: string;
  href: string;
  meta: string | null;
};

/** Order in which a citizen most likely needs the results. */
export const FTS_KINDS: FtsKind[] = ["mp", "print", "voting", "committee", "promise", "statement"];

export const FTS_KIND_LABEL: Record<FtsKind, string> = {
  print: "Ustawy i dokumenty",
  promise: "Obietnice",
  statement: "Wypowiedzi",
  voting: "Głosowania",
  committee: "Komisje",
  mp: "Posłowie",
};
