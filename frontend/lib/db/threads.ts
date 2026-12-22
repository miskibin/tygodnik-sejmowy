import "server-only";


import type { SponsorAuthority } from "@/lib/db/prints";

export type { SponsorAuthority } from "@/lib/db/prints";

export type ProcessSummary = {
  processId: number;
  term: number;
  number: string;
  title: string;
  shortTitle: string | null;
  lastStageType: string | null;
  lastStageName: string | null;
  lastStageDate: string | null;
  lastRefreshedAt: string | null;
  // Earliest top-level (depth=0) stage date — powers "N dni w procesie".
  firstStageDate: string | null;
  // From prints.sponsor_authority; coarse origin of the bill.
  sponsorAuthority: SponsorAuthority;
};
