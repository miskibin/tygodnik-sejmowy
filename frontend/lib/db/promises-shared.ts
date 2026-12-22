export const PARTY_LABEL: Record<string, string> = {
  KO: "Koalicja Obywatelska",
  L: "Lewica",
  P2050: "Polska 2050",
  PSL: "PSL",
  TD: "Trzecia Droga",
  PiS: "PiS",
  Konf: "Konfederacja",
};
export const partyLabel = (code: string): string => PARTY_LABEL[code] ?? code;
