import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Atlas Sejmu",
  description: "Mapa okręgów, zgodność klubów w głosowaniach i czas odpowiedzi ministrów na interpelacje.",
  alternates: { canonical: "/atlas" },
};

import { PageHeader } from "@/components/chrome/PageHeader";
import {
  getDistrictMap,
  getClubMoves,
  getKlubHeatmap,
  getMapPlaceholder,
  getPartyDiscipline,
  getSlowMinisters,
  getSlowMinistersPlaceholder,
  getTopicTrends,
  TOPICS_ENUM,
} from "@/lib/db/atlas";
import { getLastDataUpdate, formatDataUpdate } from "@/lib/db/freshness";
import { MapaOkregow } from "./_components/MapaOkregow";
import { HeatmapaKoalicji } from "./_components/HeatmapaKoalicji";
import { ClubMoves } from "./_components/ClubMoves";
import { NajwolniejsiMinistrowie } from "./_components/NajwolniejsiMinistrowie";
import { DyscyplinaPartyjna } from "./_components/DyscyplinaPartyjna";
import { OCzymMowiSejm } from "./_components/OCzymMowiSejm";

// Without this the page is frozen at build time and misses the nightly update.
export const revalidate = 1800;

// Vercel SSR can hit Supabase's PostgREST 8s ceiling on the voting_by_club
// view (~250k votes re-aggregated per request). Don't 500 the page if one
// module fails — render the rest and let the caller retry.
async function safe<T>(p: Promise<T>, fallback: T): Promise<T> {
  try { return await p; } catch { return fallback; }
}

export default async function AtlasPage() {
  const [heatmap, discipline, topics, mapData, moves, ministers, lastUpdate] = await Promise.all([
    safe(getKlubHeatmap(), { klubs: [], cells: [], totalVotings: 0 }),
    safe(getPartyDiscipline(), []),
    safe(getTopicTrends(), { buckets: [], topics: TOPICS_ENUM, shares: [], totalsPerBucket: [] }),
    safe(getDistrictMap(), getMapPlaceholder()),
    safe(getClubMoves(), []),
    safe(getSlowMinisters(), getSlowMinistersPlaceholder()),
    safe(getLastDataUpdate(), null),
  ]);

  return (
    <main className="bg-background text-foreground px-5 md:px-8 pt-8 md:pt-10 pb-20 sm:pb-28 min-w-0 w-full">
      <div className="max-w-[1280px] mx-auto min-w-0 w-full">
        <PageHeader title="Atlas">{`Sejm w liczbach. Dane z ${formatDataUpdate(lastUpdate)}.`}</PageHeader>

        <p className="mb-10 text-[15px]"><Link href="/powiazania" className="underline underline-offset-4">Zobacz też, którzy posłowie głosują podobnie i piszą wspólne interpelacje</Link></p>
        <div className="grid gap-12 sm:gap-16 md:gap-20 min-w-0 [&>*]:min-w-0">
          <MapaOkregow data={mapData} />
          <HeatmapaKoalicji data={heatmap} />
          <ClubMoves moves={moves} />
          <NajwolniejsiMinistrowie data={ministers} />
          <DyscyplinaPartyjna data={discipline} />
          <OCzymMowiSejm data={topics} />
        </div>

      </div>
    </main>
  );
}
