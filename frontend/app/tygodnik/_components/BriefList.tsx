"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { ArrowLeft, ArrowRight, ChevronDown, Search } from "lucide-react";
import type { NextSittingInfo, SittingInfo } from "@/lib/events-types";
import { dateRangePl as dateRange } from "@/lib/format/dates-pl";
import { pluralPl } from "@/lib/format/relative-pl";
import type { WeeklyEdition } from "@/lib/db/weekly-stories";
import { caseOutcome, DIGEST_LABEL, shortSummary, voteMeaning, weeklyDigest, type DigestGroup, type StoryVote, type WeeklyStory } from "@/lib/weekly-stories";
import { TOPICS } from "@/lib/topics";
import { matchesWeeklyFilters, type WeeklyFilters } from "@/lib/weekly-filters";
import { VoteArc, VoteBar } from "@/components/editorial/VoteArc";
import { StoryPhoto } from "./StoryPhoto";
import { WeeklySummary } from "./WeeklySummary";
import { VoteBreakdown } from "./VoteBreakdown";
import styles from "./weekly.module.css";

const storyHref = (story: WeeklyStory, term: number) => {
  const vote = caseOutcome(story.votes)?.vote;
  return story.prints[0] ? `/proces/${term}/${encodeURIComponent(story.prints[0].number)}` : vote ? `/glosowanie/${vote.id}` : story.quote ? `/mowa/${story.quote.id}` : null;
};
const hasTally = (vote: StoryVote | null | undefined) => !!vote && vote.kind !== "ON_LIST" && vote.yes + vote.no + vote.abstain > 0;

function Result({ story }: { story: WeeklyStory }) {
  const outcome = caseOutcome(story.votes);
  if (!outcome) return null;
  const veto = outcome.vote && /wniosk.*Prezydenta.*ponowne rozpatrzenie/i.test(outcome.vote.title) ? outcome.vote.majority_votes : null;
  return <div className={styles.result}>
    <p><i data-tone={outcome.tone} aria-hidden /><strong>{outcome.label}</strong></p>
    {outcome.detail && <p className={styles.procedure}>{outcome.detail}</p>}
    {veto && <p className={styles.procedure}>Do odrzucenia weta potrzeba było {veto} głosów za</p>}
  </div>;
}

/** The gist only; a story covering several bills names each of them. */
function Gist({ story, term }: { story: WeeklyStory; term: number }) {
  if (story.projectSummaries?.length) return <>{story.projectSummaries.map(p => <p key={p.number} className={styles.summary}>
    <Link href={`/proces/${term}/${p.number}`} className={styles.summaryLabel}>{p.title}</Link>: {p.lead || shortSummary(p.text, 220)}
  </p>)}</>;
  if (!story.summary) return null;
  const proposal = story.prints.some(p => p.isProject) && caseOutcome(story.votes)?.tone !== "positive";
  return <p className={styles.summary}>{proposal && <span className={styles.summaryLabel}>Projekt: </span>}{story.lead || shortSummary(story.summary, 220)}</p>;
}

/** Everything behind the decision, in one place: summary, votes, debate, documents. */
function Details({ story, term }: { story: WeeklyStory; term: number }) {
  const main = caseOutcome(story.votes)?.vote ?? null;
  const texts = story.projectSummaries?.length ? story.projectSummaries : story.summary ? [{ number: "", title: "", lead: story.lead, text: story.summary }] : [];
  const votes = story.votes.filter(v => v.id !== main?.id);
  if (!texts.length && !votes.length && !story.quote && !story.prints.length && !main) return null;
  return <details className={styles.details}>
    <summary>Szczegóły<ChevronDown size={15} aria-hidden /><span className="sr-only">: {story.title}</span></summary>
    <div>
      {texts.map(t => <div key={t.number}>{t.title && <h4>{t.title}</h4>}<WeeklySummary term={term} text={t.text} /></div>)}
      {story.quote && <figure className={styles.quote}>
        <blockquote>„{story.quote.text.replace(/^[„“"]|[”"]$/g, "")}”</blockquote>
        <figcaption>
          {story.quote.mpId ? <Link href={`/posel/${story.quote.mpId}`}>{story.quote.speaker}</Link> : story.quote.speaker}
          <Link href={`/mowa/${story.quote.id}`}>Pełna wypowiedź</Link>
        </figcaption>
      </figure>}
      {(main || votes.length > 0) && <div>
        <h4>Głosowania</h4>
        <ul className={styles.votes}>{[...(main ? [main] : []), ...votes].map(v => <li key={v.id}>
          <Link href={v.sourceUrl || `/glosowanie/${v.id}`}><strong>{voteMeaning(v).label}</strong><span>{voteMeaning(v).question}</span></Link>
          <VoteBreakdown vote={v} compact />
        </li>)}</ul>
      </div>}
      {story.prints.length > 0 && <div>
        <h4>Dokumenty</h4>
        <ul className={styles.documents}>{story.prints.map(p => <li key={p.number}><Link href={`/proces/${term}/${encodeURIComponent(p.number)}#dokumenty`}>{p.title} <small>druk {p.number}</small></Link></li>)}</ul>
      </div>}
    </div>
  </details>;
}

function Visual({ story, priority }: { story: WeeklyStory; priority?: boolean }) {
  const vote = caseOutcome(story.votes)?.vote;
  if (story.image) return <StoryPhoto key={story.image.url} image={story.image} priority={priority} fallback={hasTally(vote) ? <ArcPanel vote={vote!} /> : null} />;
  return hasTally(vote) ? <ArcPanel vote={vote!} /> : null;
}

function ArcPanel({ vote }: { vote: StoryVote }) {
  return <div className={styles.arcPanel}>
    <VoteArc vote={vote} />
    <p aria-hidden><span><strong>{vote.yes}</strong> za</span>{vote.abstain > 0 && <span><strong>{vote.abstain}</strong> wstrz.</span>}<span><strong>{vote.no}</strong> przeciw</span></p>
  </div>;
}

function Card({ story, term, lead = false }: { story: WeeklyStory; term: number; lead?: boolean }) {
  const href = storyHref(story, term);
  const vote = caseOutcome(story.votes)?.vote;
  return <article className={lead ? styles.lead : styles.card} id={`sprawa-${story.id}`} aria-labelledby={`tytul-${story.id}`}>
    <Visual story={story} priority={lead} />
    <div className={styles.cardBody}>
      {story.topics[0] && <p className={styles.topic}>{TOPICS[story.topics[0]].label}</p>}
      <h2 id={`tytul-${story.id}`}>{href ? <Link href={href}>{story.title}</Link> : story.title}</h2>
      <Result story={story} />
      <Gist story={story} term={term} />
      {story.image && hasTally(vote) && <VoteBar vote={vote!} />}
      <Details story={story} term={term} />
    </div>
  </article>;
}

function Row({ story, term }: { story: WeeklyStory; term: number }) {
  const href = storyHref(story, term);
  const vote = caseOutcome(story.votes)?.vote;
  return <article className={styles.row} id={`sprawa-${story.id}`}>
    <div>
      <h3>{href ? <Link href={href}>{story.title}</Link> : story.title}</h3>
      <Gist story={story} term={term} />
      <Details story={story} term={term} />
    </div>
    <div className={styles.rowResult}><Result story={story} />{hasTally(vote) && <VoteBar vote={vote!} />}</div>
  </article>;
}

const CARDS = 7;

export function BriefList({ edition, sitting, sittings, filters, next: upcoming }: {
  edition: WeeklyEdition; sitting: SittingInfo; sittings: SittingInfo[]; filters: WeeklyFilters; next?: NextSittingInfo | null;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const today = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Warsaw" }).format(new Date());
  const inProgress = sitting.firstDate <= today && sitting.lastDate >= today && !edition.planned;
  const [query, setQuery] = useState("");
  const [group, setGroup] = useState<DigestGroup | null>(null);
  const active = filters.topics.length > 0 || filters.personas.length > 0;
  const needle = query.trim().toLocaleLowerCase("pl");
  const scoped = edition.stories.filter(s => matchesWeeklyFilters(s, filters));
  const found = scoped.filter(s => !needle || [s.title, s.summary, ...s.prints.map(p => `${p.number} ${p.title}`), ...(s.projectSummaries ?? []).map(p => p.text)].join(" ").toLocaleLowerCase("pl").includes(needle));
  const groups = weeklyDigest(found);
  const shown = groups.filter(g => !group || g.group === group);
  const stories = shown.length === groups.length ? found : shown.flatMap(g => g.stories);
  // Cards need a picture or a tally to show; everything else is a plain row.
  const cards = needle ? [] : stories.filter(s => s.image || hasTally(caseOutcome(s.votes)?.vote)).slice(0, CARDS);
  const featured = new Set(cards.map(s => s.id));
  const rest = shown.map(g => ({ ...g, stories: g.stories.filter(s => !featured.has(s.id)) })).filter(g => g.stories.length > 0);
  const ordered = sittings.filter(s => s.firstDate && s.firstDate <= today || s.sittingNum === sitting.sittingNum).sort((a, b) => a.sittingNum - b.sittingNum);
  const index = ordered.findIndex(s => s.sittingNum === sitting.sittingNum);
  const previous = ordered[index - 1], next = index >= 0 ? ordered[index + 1] : undefined;

  return <main className={styles.edition}>
    <header className={styles.header}>
      <div><h1>{dateRange(sitting.firstDate, sitting.lastDate) || `Posiedzenie ${sitting.sittingNum}`}</h1>
        <p className={styles.editionMeta}>{sitting.sittingNum}. posiedzenie Sejmu · {edition.stories.length} {pluralPl(edition.stories.length, ["sprawa", "sprawy", "spraw"])} · {edition.voteCount} {pluralPl(edition.voteCount, ["głosowanie", "głosowania", "głosowań"])}</p>
        {upcoming && !upcoming.isActive && <p className={styles.editionMeta}>Następne posiedzenie: <Link href={`/posiedzenie/${upcoming.sittingNum}`}>{dateRange(upcoming.firstDate, upcoming.lastDate)}</Link></p>}
        {inProgress && <p className={styles.sourceNote}>Posiedzenie w trakcie · dane są uzupełniane.</p>}
      </div>
      <nav className={styles.archive} aria-label="Wybór wydania">
        <button disabled={!previous} onClick={() => { if (previous) router.push(`/tygodnik/p/${previous.sittingNum}`); }} aria-label="Poprzednie posiedzenie"><ArrowLeft size={17} aria-hidden /></button>
        <label><span className="sr-only">Wybierz posiedzenie</span><select value={sitting.sittingNum} onChange={e => router.push(`/tygodnik/p/${e.target.value}`)}>
          {ordered.map(s => <option key={s.sittingNum} value={s.sittingNum}>{s.firstDate ? dateRange(s.firstDate, s.lastDate) : `Posiedzenie ${s.sittingNum}`}</option>)}
        </select></label>
        <button disabled={!next} onClick={() => { if (next) router.push(`/tygodnik/p/${next.sittingNum}`); }} aria-label="Następne posiedzenie"><ArrowRight size={17} aria-hidden /></button>
      </nav>
    </header>
    {scoped.length > 0 && <div className={styles.filters}>
      <div role="group" aria-label="Rozstrzygnięcie" className={styles.tabs}>
        <button aria-pressed={!group} onClick={() => setGroup(null)}>Wszystkie <span>{found.length}</span></button>
        {groups.map(g => <button key={g.group} aria-pressed={group === g.group} onClick={() => setGroup(g.group)}>{DIGEST_LABEL[g.group]} <span>{g.stories.length}</span></button>)}
      </div>
      <label className={styles.search}><Search size={16} aria-hidden /><span className="sr-only">Szukaj w tym posiedzeniu</span><input type="search" placeholder="Szukaj w tym posiedzeniu" value={query} onChange={e => { setQuery(e.target.value); setGroup(null); }} /></label>
    </div>}
    {active && <p className={styles.filterStatus} role="status">Wybrane sprawy: {scoped.length} z {edition.stories.length}. <Link href={pathname}>Pokaż całe wydanie</Link></p>}
    {cards.length > 0 && <Card key={cards[0].id} story={cards[0]} term={sitting.term} lead />}
    {cards.length > 1 && <div className={styles.grid}>{cards.slice(1).map(story => <Card key={story.id} story={story} term={sitting.term} />)}</div>}
    {rest.map(g => <section key={g.group} className={styles.group}>
      <h2>{DIGEST_LABEL[g.group]}{cards.some(c => groups.find(x => x.group === g.group)?.stories.includes(c)) && ": pozostałe"}</h2>
      {g.stories.map(story => <Row key={story.id} story={story} term={sitting.term} />)}
    </section>)}
    {stories.length === 0 && <div className={styles.empty}>
      <h2>{active || needle ? "Brak spraw dla wybranych filtrów" : edition.planned ? "Posiedzenie jeszcze się nie odbyło" : "Omówienie tego posiedzenia nie jest dostępne"}</h2>
      {!active && !needle && <Link href={`/posiedzenie/${sitting.sittingNum}`}>Porządek obrad</Link>}
    </div>}
    <footer className={styles.editionFooter}><p>Streszczenia tworzy AI na podstawie druków, stenogramów i wyników głosowań Sejmu. Mogą zawierać błędy, dlatego przy każdej sprawie jest dokument źródłowy.</p><nav aria-label="Opcje tygodnika"><Link href="/preferencje">Moje tematy</Link><a href="/rss.xml">RSS</a></nav></footer>
  </main>;
}
