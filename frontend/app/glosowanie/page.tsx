import type { Metadata } from "next";
import Link from "next/link";
import { DirectoryPage, DirectorySearch, StatusText, directoryHref, directoryStyles as styles, readText } from "@/components/directory/Directory";
import { UrlSelect } from "@/components/directory/UrlSelect";
import { getLatestSittingWithEvents, getSittingsIndex } from "@/lib/db/events";
import { getSittingVotingCases, searchVotingCases, type VotingCase } from "@/lib/db/voting-directory";
import { dateRangePl, fullDatePl, todayWarsaw } from "@/lib/format/dates-pl";
import { pluralPl } from "@/lib/format/relative-pl";
import { voteMeaning } from "@/lib/weekly-stories";

export const metadata: Metadata = {
  title: "Głosowania",
  description: "Co Sejm przyjął, a co odrzucił: wyniki głosowań opisane zwykłym językiem.",
  alternates: { canonical: "/glosowanie" },
};

function CaseRow({ item }: { item: VotingCase }) {
  const { outcome, votes } = item;
  const main = outcome.vote;
  const rest = votes.filter(v => v.id !== main?.id);
  return <li className={styles.row}>
    <p className={styles.rowMeta}>
      <StatusText tone={outcome.tone}>{outcome.label}</StatusText>
      <time dateTime={item.date}>{fullDatePl(item.date)}</time>
    </p>
    <h2><Link href={main ? `/glosowanie/${main.id}` : item.printNumber ? `/proces/10/${item.printNumber}` : `/glosowanie/${votes[0].id}`}>{item.title}</Link></h2>
    {outcome.detail && <p className={styles.lead}>{outcome.detail}</p>}
    {main && main.kind !== "ON_LIST" && main.yes + main.no + main.abstain > 0 && <p className={styles.tally}>
      <span><strong>{main.yes}</strong> za</span><span><strong>{main.no}</strong> przeciw</span><span><strong>{main.abstain}</strong> wstrzymało się</span>
      {main.motion_polarity === "reject" && <span>(głosowano nad odrzuceniem projektu)</span>}
    </p>}
    {rest.length > 0 && <details className={styles.more}>
      <summary>{main ? "Pozostałe głosowania w tej sprawie" : "Głosowania nad poprawkami"} ({rest.length})</summary>
      <ul>{rest.map(vote => {
        const meaning = voteMeaning(vote);
        return <li key={vote.id}><Link href={`/glosowanie/${vote.id}`}>
          {meaning.label}{vote.kind !== "ON_LIST" && ` · ${vote.yes} za, ${vote.no} przeciw`}
          <span>{meaning.question}</span>
        </Link></li>;
      })}</ul>
    </details>}
  </li>;
}

export default async function VotingsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const q = readText(params.q);
  const [sittings, latest] = await Promise.all([getSittingsIndex(10), getLatestSittingWithEvents(10)]);
  const held = sittings.filter(s => s.firstDate && s.firstDate <= todayWarsaw());
  const requested = Number(readText(params.posiedzenie));
  const sitting = held.find(s => s.sittingNum === requested) ?? held.find(s => s.sittingNum === latest?.sittingNum) ?? held[0];
  const cases = q.length >= 2 ? await searchVotingCases(q) : sitting ? await getSittingVotingCases(sitting.sittingNum) : [];

  return <DirectoryPage title="Głosowania">
    <DirectorySearch path="/glosowanie" query={q} label="Szukaj głosowania" placeholder="Np. budżet, prawo wodne, wotum nieufności" />
    {q ? <p className={styles.count}>
      {cases.length} {pluralPl(cases.length, ["głosowanie", "głosowania", "głosowań"])} dla „{q}”{cases.length === 60 && " (najbardziej pasujące)"}. <Link href="/glosowanie">Wróć do ostatniego posiedzenia</Link>
    </p> : sitting && <div className={styles.filters}><div className={styles.selects}>
      <UrlSelect label="Posiedzenie" value={directoryHref("/glosowanie", { posiedzenie: sitting.sittingNum })}
        options={held.map(s => ({ href: directoryHref("/glosowanie", { posiedzenie: s.sittingNum }), label: `${dateRangePl(s.firstDate, s.lastDate)} (posiedzenie ${s.sittingNum})` }))} />
      <Link href={`/tygodnik/p/${sitting.sittingNum}`}>Omówienie posiedzenia</Link>
    </div></div>}
    {cases.length === 0 ? <p className={styles.empty}>{q
      ? <>Nie ma głosowań pasujących do „{q}”. <Link href={directoryHref("/szukaj", { q })}>Szukaj w całym serwisie</Link>.</>
      : "Na tym posiedzeniu nie odnotowano głosowań."}</p>
      : <ul className={styles.list}>{cases.map(item => <CaseRow key={item.key} item={item} />)}</ul>}
  </DirectoryPage>;
}
