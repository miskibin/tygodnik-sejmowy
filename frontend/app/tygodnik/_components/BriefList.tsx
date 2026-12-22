"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { flushSync } from "react-dom";
import { ArrowLeft, ArrowRight, FileText, Search, X } from "lucide-react";
import type { NextSittingInfo, SittingInfo } from "@/lib/events-types";
import { dateRangePl as dateRange, fullDatePl } from "@/lib/format/dates-pl";
import { pluralPl } from "@/lib/format/relative-pl";
import type { WeeklyEdition } from "@/lib/db/weekly-stories";
import { caseOutcome, DIGEST_LABEL, shortSummary, voteMeaning, weeklyDigest, type WeeklyStory } from "@/lib/weekly-stories";
import { TOPICS, type TopicId } from "@/lib/topics";
import { matchesWeeklyFilters, type WeeklyFilters } from "@/lib/weekly-filters";
import { VoteSummary } from "@/components/editorial/VoteSummary";
import { StoryPhoto } from "./StoryPhoto";
import { WeeklySummary } from "./WeeklySummary";
import { VoteBreakdown } from "./VoteBreakdown";
import styles from "./weekly.module.css";

/** The gist first; the complete summary stays one tap away. */
function Gist({ lead, text, term, label }: { lead: string | null; text: string; term: number; label?: React.ReactNode }) {
  const gist = lead || shortSummary(text, 280)!;
  return <div className={styles.summary}>
    <p>{label}{gist}</p>
    {text.replace(/\*\*/g, "").trim() !== gist && <details className={styles.fullSummary}>
      <summary>Więcej szczegółów</summary>
      <WeeklySummary term={term} text={text} />
    </details>}
  </div>;
}

function Story({ story, term }: { story: WeeklyStory; term: number }) {
  const outcome = caseOutcome(story.votes);
  const main = outcome?.vote ?? null;
  const href = story.prints[0] ? `/proces/${term}/${story.prints[0].number}` : main ? `/glosowanie/${main.id}` : story.quote ? `/mowa/${story.quote.id}` : null;
  const date = main?.date ?? story.votes[0]?.date;
  const hasProjects = story.prints.some(p => p.isProject);
  const otherVotes = story.votes.filter(v => v.id !== main?.id);

  return <article className={styles.story} id={`sprawa-${story.id}`} aria-labelledby={`tytul-${story.id}`}>
    <div className={styles.storyContent}>
      <div className={styles.storyIntro}>
        <div className={styles.storyMeta}>
          {date && <time dateTime={date}>{fullDatePl(date)}</time>}
          {story.topics[0] && <span className={styles.topic}>{TOPICS[story.topics[0]].label}</span>}
          {story.prints[0] && <span>Druk {story.prints[0].number}</span>}
          {story.phase !== "Debata i głosowania" && !story.title.toLocaleLowerCase("pl").includes(story.phase.toLocaleLowerCase("pl")) && <span>{story.phase}</span>}
        </div>
        <h2 id={`tytul-${story.id}`} className={styles.storyTitle}>{href ? <Link href={href}>{story.title}</Link> : story.title}</h2>
        {outcome && <div className={styles.result}>
          <p><i data-tone={outcome.tone} aria-hidden /><strong>{outcome.label}</strong></p>
          {outcome.detail && <p className={styles.procedure}>{outcome.detail}</p>}
        </div>}
      </div>
      <div className={styles.storyCopy}>
        <div className={styles.storyBody}>
          {story.projectSummaries && story.projectSummaries.length > 0 ? story.projectSummaries.map(p => <Gist key={p.number} term={term} lead={p.lead} text={p.text}
            label={<><Link href={`/proces/${term}/${p.number}`} className={styles.summaryLabel}>{p.title}</Link>: </>} />)
          : story.summary && <Gist term={term} lead={story.lead} text={story.summary}
            label={hasProjects && outcome?.tone !== "positive" ? <span className={styles.summaryLabel}>Projekt: </span> : undefined} />}
        </div>
        <div className={styles.actions}>
          {href && <Link className={styles.primaryLink} href={href}>{story.prints.length ? "Przebieg sprawy" : main ? "Wynik głosowania" : "Pełna wypowiedź"}<ArrowRight size={17} aria-hidden /></Link>}
        </div>
        <div className={styles.disclosures}>
          {otherVotes.length > 0 && <details className={styles.voteDetails}>
            <summary>{main ? "Pozostałe głosowania" : "Głosowania nad poprawkami"} <span>{otherVotes.length}</span></summary>
            <ol>{otherVotes.map(v => <li key={v.id}>
              <Link href={v.sourceUrl || `/glosowanie/${v.id}`}><span>{voteMeaning(v).question}</span><strong>{voteMeaning(v).label}</strong></Link>
              <VoteBreakdown vote={v} compact />
            </li>)}</ol>
          </details>}
          {story.quote && <details className={styles.debateDetails}>
            <summary>Fragment debaty</summary>
            <figure className={styles.quote}>
              <blockquote>„{story.quote.text.replace(/^[„“"]|[”"]$/g, "")}”</blockquote>
              <figcaption>
                {story.quote.mpId ? <Link href={`/posel/${story.quote.mpId}`}>{story.quote.speaker}</Link> : story.quote.speaker}
                <Link href={`/mowa/${story.quote.id}`}>Pełna wypowiedź <span aria-hidden>→</span></Link>
              </figcaption>
            </figure>
          </details>}
        </div>
      </div>
    </div>
    {(story.image || main || story.prints.length > 0) && <aside className={styles.storyAside} aria-label={`Ilustracja, wynik i dokumenty: ${story.title}`}>
      {story.image && <StoryPhoto key={story.image.url} image={story.image} />}
      {main && <VoteSummary vote={main} />}
      {story.prints.length > 0 && <details className={styles.documents}>
        <summary>Dokumenty źródłowe <span>{story.prints.length}</span></summary>
        <ul>{story.prints.map(print => <li key={print.number}>
          <Link href={`/proces/${term}/${print.number}#dokumenty`}><FileText size={19} aria-hidden /><span>{print.title}<small>Druk {print.number}</small></span><ArrowRight size={15} aria-hidden /></Link>
        </li>)}</ul>
      </details>}
    </aside>}
  </article>;
}

export function BriefList({ edition, sitting, sittings, filters, next: upcoming }: {
  edition: WeeklyEdition; sitting: SittingInfo; sittings: SittingInfo[]; filters: WeeklyFilters; next?: NextSittingInfo | null;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const today = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Warsaw" }).format(new Date());
  const inProgress = sitting.firstDate <= today && sitting.lastDate >= today && !edition.planned;
  const [visible, setVisible] = useState(8);
  const [query, setQuery] = useState("");
  const [topic, setTopic] = useState<TopicId | "">("");
  const [status, setStatus] = useState("");
  const active = filters.topics.length > 0 || filters.personas.length > 0;
  const scopedStories = edition.stories.filter(s => matchesWeeklyFilters(s, filters));
  const topics = [...new Set(scopedStories.flatMap(s => s.topics))];
  const statuses = [...new Set(scopedStories.flatMap(s => {
    const label = caseOutcome(s.votes)?.label;
    return label ? [label] : [];
  }))];
  const needle = query.trim().toLocaleLowerCase("pl");
  const stories = scopedStories.filter(s => (!topic || s.topics.includes(topic))
    && (!status || caseOutcome(s.votes)?.label === status)
    && (!needle || [s.title, s.summary, ...s.prints.map(p => `${p.number} ${p.title}`), ...(s.projectSummaries ?? []).map(p => p.text)].join(" ").toLocaleLowerCase("pl").includes(needle)));
  const locallyFiltered = !!(needle || topic || status);
  const digest = !locallyFiltered && !active ? weeklyDigest(edition.stories) : [];
  const ordered = sittings.filter(s => s.firstDate && s.firstDate <= today || s.sittingNum === sitting.sittingNum).sort((a, b) => a.sittingNum - b.sittingNum);
  const index = ordered.findIndex(s => s.sittingNum === sitting.sittingNum);
  const previous = ordered[index - 1], next = index >= 0 ? ordered[index + 1] : undefined;
  const reset = () => { setQuery(""); setTopic(""); setStatus(""); setVisible(8); };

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
    {digest.length > 0 && <section className={styles.digest} aria-label="Decyzje w skrócie">
      {digest.map(({ group, stories }) => <div key={group}>
        <h2>{DIGEST_LABEL[group]} <span>{stories.length}</span></h2>
        <ul>{stories.map(story => <li key={story.id}>
          <a href={`#sprawa-${story.id}`} onClick={() => flushSync(() => setVisible(edition.stories.length))}>{story.title}</a>
          {group === "veto" && <small>{caseOutcome(story.votes)?.label}</small>}
        </li>)}</ul>
      </div>)}
    </section>}
    {edition.stories.length > 0 && <div className={styles.filters}>
      {topics.length > 0 && <label><span className="sr-only">Filtruj według tematu</span><select value={topic} onChange={e => { setTopic(e.target.value as TopicId | ""); setVisible(8); }}><option value="">Temat</option>{topics.map(t => <option key={t} value={t}>{TOPICS[t].label}</option>)}</select></label>}
      {statuses.length > 1 && <label><span className="sr-only">Filtruj według wyniku</span><select value={status} onChange={e => { setStatus(e.target.value); setVisible(8); }}><option value="">Wynik</option>{statuses.map(s => <option key={s} value={s}>{s}</option>)}</select></label>}
      <label className={styles.search}><Search size={15} aria-hidden /><span className="sr-only">Szukaj w tym posiedzeniu</span><input type="search" placeholder="Szukaj w tym posiedzeniu" value={query} onChange={e => { setQuery(e.target.value); setVisible(8); }} /></label>
    </div>}
    {(active || locallyFiltered) && <div className={styles.filterStatus} role="status">
      <span>Wybrane sprawy: {stories.length} z {edition.stories.length}</span>
      {locallyFiltered && <button onClick={reset}>Wyczyść filtry<X size={13} aria-hidden /></button>}
      {active && <Link href={pathname}>Pokaż całe wydanie</Link>}
    </div>}
    {stories.slice(0, visible).map(story => <Story key={story.id} story={story} term={sitting.term} />)}
    {stories.length === 0 && <div className={styles.empty}>
      <h2>{active || locallyFiltered ? "Brak spraw dla wybranych filtrów" : edition.planned ? "Posiedzenie jeszcze się nie odbyło" : "Omówienie tego posiedzenia nie jest dostępne"}</h2>
      {!active && !locallyFiltered && <Link href={`/posiedzenie/${sitting.sittingNum}`}>Porządek obrad</Link>}
    </div>}
    {stories.length > visible && <button className={styles.more} onClick={() => setVisible(n => n + 8)}>Pokaż kolejne sprawy <span>Pozostało: {stories.length - visible} <span aria-hidden>↓</span></span></button>}
    <footer className={styles.editionFooter}><p>Streszczenia tworzy AI na podstawie druków, stenogramów i wyników głosowań Sejmu. Mogą zawierać błędy, dlatego przy każdej sprawie jest dokument źródłowy.</p><nav aria-label="Opcje tygodnika"><Link href="/preferencje">Moje tematy</Link><a href="/rss.xml">RSS</a></nav></footer>
  </main>;
}
