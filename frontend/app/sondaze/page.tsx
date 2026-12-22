import {
  getPollAverages30d,
  getPollTrendQuarterly,
  getRecentPolls,
  getPollsterSummary,
  TREND_DEFAULT_PARTIES,
} from "@/lib/db/polls";
import { getKlubPairAgreement, DEFAULT_TERM as COHESION_TERM } from "@/lib/db/coalition_agreement";
import { getLastDataUpdate, formatDataUpdate } from "@/lib/db/freshness";
import { RESIDUAL_CODES } from "./_components/partyMeta";
import { Average30dGrid } from "./_components/Average30dGrid";
import { QuarterlyTrendChart } from "./_components/QuarterlyTrendChart";
import { RecentPollsList } from "./_components/RecentPollsList";
import { PollstersStrip } from "./_components/PollstersStrip";
import { SondazeHero } from "./_components/SondazeHero";
import { SondazeTabsClient } from "./_components/SondazeTabsClient";
import { KoalicjeStub } from "./_components/KoalicjeStub";
import { PageHeader } from "@/components/chrome/PageHeader";

// Without this the page is frozen at build time and misses the nightly update.
export const revalidate = 1800;

const TREND_INCLUSION_PCT = 3;

export const metadata = {
  title: "Sondaże",
  description:
    "Co Polacy myślą o partiach. Średnia ważona z ostatnich 30 dni, projekcja mandatów i historyczne trendy kwartalne.",
  alternates: { canonical: "/sondaze" },
};

async function safe<T>(p: Promise<T>, fallback: T): Promise<T> {
  try {
    return await p;
  } catch {
    return fallback;
  }
}

export default async function SondazePage() {
  const averages = await safe(getPollAverages30d(), []);

  const trendParties = (() => {
    const eligible = averages
      .filter((r) => !RESIDUAL_CODES.has(r.party_code) && r.percentage_avg >= TREND_INCLUSION_PCT)
      .map((r) => r.party_code);
    return eligible.length > 0 ? eligible : [...TREND_DEFAULT_PARTIES];
  })();

  const [trend, recent, pollsters, agreement, lastUpdate] = await Promise.all([
    safe(getPollTrendQuarterly(trendParties), []),
    safe(getRecentPolls(20), []),
    safe(getPollsterSummary(), []),
    safe(getKlubPairAgreement(COHESION_TERM), { byPair: new Map() }),
    safe(getLastDataUpdate(), null),
  ]);


  const tabs = [
    { id: "teraz", label: "Średnia" },
    { id: "trend", label: "Zmiany w czasie" },
    { id: "koalicje", label: "Możliwe koalicje" },
    { id: "lista", label: "Ostatnie sondaże", count: recent.length },
  ];

  return (
    <main className="bg-background text-foreground px-5 md:px-8 pt-8 md:pt-10 pb-12 sm:pb-16 min-w-0">
      <div className="max-w-[1280px] mx-auto min-w-0">
        <PageHeader title="Sondaże" />
        <SondazeHero rows={averages} lastUpdateLabel={formatDataUpdate(lastUpdate)} />

        <div className="mt-8 sm:mt-12">
          <SondazeTabsClient
            tabs={tabs}
            panels={{
              teraz: <Average30dGrid rows={averages} />,
              trend: <QuarterlyTrendChart rows={trend} />,
              koalicje: <KoalicjeStub rows={averages} agreement={agreement} term={COHESION_TERM} />,
              lista: (
                <div className="space-y-12 sm:space-y-16">
                  <RecentPollsList rows={recent} averages={averages} />
                  <PollstersStrip rows={pollsters} />
                </div>
              ),
            }}
          />
        </div>

        <section className="mt-12 max-w-[72ch] border-t border-border pt-7 text-[14px] leading-[1.65] text-secondary-foreground">
          <h2 className="text-[17px] font-semibold text-foreground">Jak to liczymy</h2>
          <p className="mt-2">Sondaż sprzed tygodnia waży około 70% tego co dzisiejszy, a sprzed dwóch tygodni połowę. Mandaty dzielimy proporcjonalnie między partie, które przekraczają 5%. Nie uwzględniamy progu 8% dla koalicji ani podziału na okręgi.</p>
          <p className="mt-2">Sondaże pochodzą z zestawienia w Wikipedii (CC BY-SA): IBRiS, CBOS, Kantar, United Surveys, OPINIA24, Pollster i inne.</p>
        </section>
      </div>
    </main>
  );
}
