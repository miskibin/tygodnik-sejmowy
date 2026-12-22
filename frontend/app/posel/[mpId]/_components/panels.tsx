import Link from "next/link";
import { DirectoryTabs, Pager, StatusText, directoryHref, directoryStyles as styles } from "@/components/directory/Directory";
import { getMpThisWeek } from "@/lib/db/mps";
import { getMpPromiseAlignments, getMpQuestionsRows, getMpQuestionsStats, getMpStatementsRows, getMpVotes, MP_VOTES_PAGE, type MpVoteRow } from "@/lib/db/posel-tabs";
import { fullDatePl, voteDatePl } from "@/lib/format/dates-pl";
import { pluralPl } from "@/lib/format/relative-pl";
import { readableTitle, voteMeaning } from "@/lib/weekly-stories";
import mpStyles from "../../posel.module.css";

const PAGE = 20;
const CHOICE: Record<string, string> = { YES: "za", NO: "przeciw", ABSTAIN: "wstrzymanie się", ABSENT: "nie oddano", VOTE_VALID: "oddany", PRESENT: "bez wyboru", VOTE_INVALID: "nieważny" };
const QUESTION: Record<string, string> = { interpellation: "Interpelacja", interpelacja: "Interpelacja", written: "Zapytanie", zapytanie: "Zapytanie", oral: "Pytanie ustne" };
/** The row already says it is a question; start with what it is about. */
const subject = (title: string) => title.replace(/^(?:interpelacja|zapytanie)(?: poselska| poselskie)?\s+(?=w sprawie)/i, "").replace(/^w/, "W");
const tabHref = (mpId: number, params: Record<string, string | number | undefined>) => directoryHref(`/posel/${mpId}`, params);

export async function ActivityPanel({ mpId }: { mpId: number }) {
  const events = await getMpThisWeek(mpId, 10, 10);
  if (events.length === 0) return <p className={styles.empty}>Nie ma jeszcze wystąpień ani interpelacji tej osoby.</p>;
  return <ul className={styles.list}>{events.map((event, i) => <li key={i} className={styles.row}>
    <p className={styles.rowMeta}><span>{event.kind === "question" ? "Interpelacja lub zapytanie" : "Wystąpienie w Sejmie"}</span>{event.date && <time dateTime={event.date}>{fullDatePl(event.date)}</time>}</p>
    <h2>{event.statementId ? <Link href={`/mowa/${event.statementId}`}>{event.title}</Link> : subject(event.title)}</h2>
    {event.kind === "question" && event.subtitle && <p className={styles.lead}>Do: {event.subtitle}</p>}
  </li>)}</ul>;
}

function VoteItem({ vote }: { vote: MpVoteRow }) {
  const meaning = voteMeaning(vote);
  const against = vote.club_line && vote.club_line !== vote.vote && ["YES", "NO", "ABSTAIN"].includes(vote.vote);
  return <li className={styles.row}>
    <p className={styles.rowMeta}><time dateTime={vote.date ?? undefined}>{vote.date && voteDatePl(vote.date)}</time><span>{meaning.label}</span></p>
    <h2><Link href={`/glosowanie/${vote.id}`}>{vote.print_title || vote.short_title || readableTitle(vote.title)}</Link></h2>
    <p className={styles.lead}>{meaning.question}</p>
    <p className={mpStyles.vote}>Głos: <strong>{CHOICE[vote.vote] ?? vote.vote}</strong>
      {against && <span className={mpStyles.against}>inaczej niż większość klubu ({CHOICE[vote.club_line!]})</span>}</p>
  </li>;
}

export async function VotesPanel({ mpId, dissent, page }: { mpId: number; dissent: boolean; page: number }) {
  const { totals, rows } = await getMpVotes(mpId, { dissent, page });
  const count = dissent ? totals.dissent : totals.total;
  const n = (value: number) => value.toLocaleString("pl-PL");
  return <>
    <p className={mpStyles.note}>W tej kadencji: {n(totals.yes)} {pluralPl(totals.yes, ["głos", "głosy", "głosów"])} za, {n(totals.no)} przeciw, {n(totals.abstain)} wstrzymujących się. Bez oddanego głosu: {n(totals.absent)}.</p>
    <div className={styles.filters}><DirectoryTabs label="Które głosowania" tabs={[
      { label: "Wszystkie", count: totals.total, active: !dissent, href: tabHref(mpId, { widok: "glosowania" }) },
      { label: "Inaczej niż klub", count: totals.dissent, active: dissent, href: tabHref(mpId, { widok: "glosowania", glosy: "wbrew" }) },
    ]} /></div>
    {rows.length === 0 ? <p className={styles.empty}>{dissent ? "W żadnym głosowaniu ta osoba nie zagłosowała inaczej niż większość jej klubu." : "Nie ma jeszcze głosowań tej osoby."}</p>
      : <ul className={styles.list}>{rows.map(vote => <VoteItem key={vote.id} vote={vote} />)}</ul>}
    <Pager page={page} pages={Math.ceil(count / MP_VOTES_PAGE)} href={p => tabHref(mpId, { widok: "glosowania", glosy: dissent ? "wbrew" : undefined, strona: p })} />
  </>;
}

export async function QuestionsPanel({ mpId, page }: { mpId: number; page: number }) {
  const [stats, rows] = await Promise.all([getMpQuestionsStats(mpId), getMpQuestionsRows(mpId, 10, (page - 1) * PAGE, PAGE)]);
  if (stats.total === 0) return <p className={styles.empty}>Ta osoba nie złożyła interpelacji ani zapytań w tej kadencji.</p>;
  const top = stats.recipientsTop.slice(0, 3).map(r => `${r.name} (${r.count})`);
  return <>
    <p className={mpStyles.note}>
      Najczęściej do: {top.join(", ")}.{stats.delayedCount > 0 && <> W {stats.delayedCount} z {stats.total} {pluralPl(stats.total, ["przypadku", "przypadków", "przypadków"])} odpowiedź przyszła po terminie lub nadal jest spóźniona.</>}
    </p>
    <ul className={styles.list}>{rows.map(row => <li key={row.questionId} className={styles.row}>
      <p className={styles.rowMeta}><span>{QUESTION[row.kind] ?? "Interpelacja"} nr {row.num}</span>{row.sentDate && <time dateTime={row.sentDate}>{fullDatePl(row.sentDate)}</time>}
        {(row.answerDelayedDays ?? 0) > 0 && <StatusText tone="waiting">{row.answerDelayedDays} {pluralPl(row.answerDelayedDays!, ["dzień", "dni", "dni"])} po terminie</StatusText>}</p>
      <h2>{subject(row.title)}</h2>
      {row.recipients.length > 0 && <p className={styles.lead}>Do: {row.recipients.join(", ")}</p>}
    </li>)}</ul>
    <Pager page={page} pages={Math.ceil(stats.total / PAGE)} href={p => tabHref(mpId, { widok: "interpelacje", strona: p })} />
  </>;
}

export async function StatementsPanel({ mpId, total, page }: { mpId: number; total: number; page: number }) {
  const rows = await getMpStatementsRows(mpId, 10, (page - 1) * PAGE, PAGE);
  if (rows.length === 0) return <p className={styles.empty}>Nie ma wystąpień tej osoby na posiedzeniach Sejmu w tej kadencji.</p>;
  return <>
    <ul className={styles.list}>{rows.map(row => <li key={row.id} className={styles.row}>
      <p className={styles.rowMeta}>{row.date && <time dateTime={row.date}>{fullDatePl(row.date)}</time>}{row.rapporteur && <span>jako sprawozdawca</span>}</p>
      <h2><Link href={`/mowa/${row.id}`}>{row.excerpt || "Wystąpienie na posiedzeniu Sejmu"}</Link></h2>
    </li>)}</ul>
    <Pager page={page} pages={Math.ceil(total / PAGE)} href={p => tabHref(mpId, { widok: "wystapienia", strona: p })} />
  </>;
}

const VERDICT = {
  aligned: { tone: "positive", label: "zgodnie z obietnicą" }, opposed: { tone: "negative", label: "wbrew obietnicy" },
  absent: { tone: "neutral", label: "głosu nie oddano" }, neutral: { tone: "neutral", label: "głosowanie nie przesądza" },
} as const;

export async function PromisesPanel({ mpId }: { mpId: number }) {
  const data = await getMpPromiseAlignments(mpId);
  const rows = data.rows.map(row => ({ ...row, votes: row.votes.filter(v => v.vote !== "NONE") })).filter(row => row.votes.length > 0);
  if (rows.length === 0) return <p className={styles.empty}>Nie znaleźliśmy głosowań powiązanych z obietnicami partii tej osoby.</p>;
  return <>
    <p className={mpStyles.note}>Obietnice wyborcze partii zestawione z głosami tej osoby nad projektami, które ich dotyczą. Projekty dobiera AI, dlatego sprawdź szczegóły przed wyciągnięciem wniosków.</p>
    <ul className={styles.list}>{rows.map(row => <li key={row.promiseId} className={styles.row}>
      <h2>{row.promiseTitle}</h2>
      {row.votes.map((vote, i) => { const verdict = VERDICT[vote.alignment ?? "neutral"]; return <p key={i} className={styles.lead}>
        <StatusText tone={verdict.tone}>{verdict.label}</StatusText> · <Link className="underline underline-offset-4" href={`/proces/${vote.printTerm}/${vote.printNumber}`}>{vote.printShort || `druk ${vote.printNumber}`}</Link>, głos: {CHOICE[vote.vote] ?? vote.vote}
      </p>; })}
    </li>)}</ul>
  </>;
}
