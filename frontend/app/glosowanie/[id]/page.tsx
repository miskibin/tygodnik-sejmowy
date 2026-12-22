import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { ClubBadge } from "@/components/clubs/ClubBadge";
import { StatusText, directoryStyles } from "@/components/directory/Directory";
import { Hemicycle460 } from "@/components/voting/Hemicycle460";
import { MarkdownText } from "@/components/text/MarkdownText";
import { isUnaffiliated } from "@/lib/clubs/filter";
import { getProcessStatus } from "@/lib/db/process-directory";
import { getVotingPageData } from "@/lib/db/voting";
import { voteDatePl } from "@/lib/format/dates-pl";
import { nextStep } from "@/lib/process-status";
import { readableTitle, voteMeaning } from "@/lib/weekly-stories";
import { VOTE_LABEL, clubLabel } from "./labels";
import { Roster } from "./Roster";
import styles from "./vote.module.css";

type Params = { params: Promise<{ id: string }> };

const load = cache(async (raw: string) => {
  const id = Number(raw);
  return Number.isSafeInteger(id) && id > 0 ? getVotingPageData(id) : null;
});

function describe(data: NonNullable<Awaited<ReturnType<typeof load>>>) {
  const { header, options, linkedPrint } = data;
  const meaning = voteMeaning({ ...header, id: header.voting_id, short_title: null, kind: header.kind ?? undefined, options });
  const title = (header.kind !== "ON_LIST" && linkedPrint?.short_title) || readableTitle(header.title);
  return { meaning, title };
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { id } = await params;
  const data = await load(id);
  if (!data) return {};
  const { meaning, title } = describe(data);
  const { header } = data;
  return {
    title: `${title}: głosowanie w Sejmie`,
    description: `${meaning.label}. ${voteDatePl(header.date)}: ${header.yes} za, ${header.no} przeciw, ${header.abstain} wstrzymało się. Zobacz, jak głosował Twój poseł.`,
    alternates: { canonical: `/glosowanie/${header.voting_id}` },
  };
}

export default async function VotingDetailPage({ params }: Params) {
  const data = await load((await params).id);
  if (!data) notFound();
  const { header, clubs, seats, linkedPrint, relatedVotings } = data;
  const { meaning, title } = describe(data);
  const rebels = data.rebels.filter(rebel => !isUnaffiliated(rebel.club_ref));
  const onList = header.kind === "ON_LIST";
  const status = linkedPrint ? await getProcessStatus(header.term, linkedPrint.parent_number ?? linkedPrint.number) : null;
  const processHref = status ? `/proces/${status.term}/${status.number}` : linkedPrint ? `/proces/${header.term}/${linkedPrint.number}` : null;
  const sejmUrl = `https://www.sejm.gov.pl/Sejm${header.term}.nsf/agent.xsp?symbol=glosowania&NrKadencji=${header.term}&NrPosiedzenia=${header.sitting}&NrGlosowania=${header.voting_number}`;
  // The Sejm API sends local time without an offset and it is stored as is.
  const time = new Date(header.date).toLocaleTimeString("pl-PL", { timeZone: "UTC", hour: "2-digit", minute: "2-digit" });
  const counts = [["YES", header.yes, "za"], ["NO", header.no, "przeciw"], ["ABSTAIN", header.abstain, "wstrzymało się"], ["ABSENT", header.not_participating, "nie głosowało"]] as const;
  // Only thresholds above a simple majority change how the result is read.
  const special = !onList && header.majority_votes != null && header.majority_votes > 0 && header.majority_type !== "SIMPLE_MAJORITY";
  const next = status ? nextStep(status) : null;
  const roster = seats.map(({ mp_id, mp_name, club_ref, vote, district_name }) => ({ mp_id, mp_name, club_ref, vote, district_name }))
    .sort((a, b) => a.mp_name.split(" ").at(-1)!.localeCompare(b.mp_name.split(" ").at(-1)!, "pl") || a.mp_name.localeCompare(b.mp_name, "pl"));

  return <main className={directoryStyles.page}>
    <Link className={styles.back} href={`/glosowanie?posiedzenie=${header.sitting}`}>← Głosowania z tego posiedzenia</Link>
    <header className={styles.head}>
      <p className={directoryStyles.rowMeta}>
        <StatusText tone={meaning.tone}>{meaning.label}</StatusText>
        <time dateTime={header.date}>{voteDatePl(header.date)}, {time}</time>
      </p>
      <h1>{title}</h1>
      {!onList && <p className={styles.question}>Przedmiot głosowania: {lowerFirst(meaning.question)}.</p>}
    </header>

    {onList ? <ul className={styles.options}>{options(data).map(option => <li key={option.name}><span>{option.name}</span><strong>{option.votes}</strong></li>)}</ul>
      : <div className={styles.result}>
        <div>
          <dl className={styles.counts}>{counts.map(([key, count, label]) => <div key={key}><dt><i data-vote={key} aria-hidden />{label}</dt><dd>{count}</dd></div>)}</dl>
          {special && <p className={styles.threshold}>Potrzeba było co najmniej <strong>{header.majority_votes}</strong> głosów za.</p>}
        </div>
        {seats.length > 0 && <Hemicycle460 seats={seats} />}
      </div>}

    {!onList && linkedPrint && (linkedPrint.summary_plain || linkedPrint.impact_punch) && <section className={directoryStyles.group}>
      <header><h2>Czego dotyczy projekt</h2>{processHref && <Link href={processHref}>Zobacz całą sprawę</Link>}</header>
      <div className={styles.text}>
        <MarkdownText text={linkedPrint.summary_plain || linkedPrint.impact_punch!} />
        {status && <p><strong>Obecny stan: {lowerFirst(status.status_label)}.</strong>{next && ` ${next}`}</p>}
      </div>
    </section>}

    {!onList && clubs.length > 0 && <section className={directoryStyles.group}>
      <header><h2>Jak głosowały kluby</h2></header>
      <table className={styles.clubs}>
        <thead><tr><th scope="col">Klub</th><th scope="col" className={styles.bar}><span className="sr-only">Rozkład</span></th><th scope="col">Za</th><th scope="col">Przeciw</th><th scope="col">Wstrz.</th><th scope="col">Nie głos.</th></tr></thead>
        <tbody>{clubs.map(club => <tr key={club.club_ref}>
          <td><span><ClubBadge klub={club.club_ref} variant="logo" size="md" />{clubLabel(club.club_ref)}</span></td>
          <td className={styles.bar} aria-hidden><div>{([["YES", club.yes], ["NO", club.no], ["ABSTAIN", club.abstain]] as const).map(([key, count]) =>
            count > 0 && <i key={key} data-vote={key} style={{ width: `${count / (club.total || 1) * 100}%` }} />)}</div></td>
          <td>{club.yes}</td><td>{club.no}</td><td>{club.abstain}</td><td>{club.not_voting}</td>
        </tr>)}</tbody>
      </table>
    </section>}

    {!onList && rebels.length > 0 && <section className={directoryStyles.group}>
      <header><h2>Zagłosowali inaczej niż większość klubu</h2><span>{rebels.length}</span></header>
      <ul className={styles.votes}>{rebels.map(rebel => <li key={rebel.mp_id}><Link href={`/posel/${rebel.mp_id}`} prefetch={false}>
        <span><strong>{rebel.name}</strong><small>{clubLabel(rebel.club_ref)}</small></span>
        <span><i data-vote={rebel.actual} aria-hidden />{VOTE_LABEL[rebel.actual]}</span>
      </Link></li>)}</ul>
    </section>}

    {!onList && roster.length > 0 && <section className={directoryStyles.group}>
      <header><h2>Jak głosował Twój poseł</h2></header>
      <Roster seats={roster} />
    </section>}

    {relatedVotings.length > 0 && <section className={directoryStyles.group}>
      <header><h2>Inne głosowania w tej sprawie</h2></header>
      <ul className={directoryStyles.list}>{relatedVotings.map(vote => {
        const other = voteMeaning(vote);
        return <li key={vote.id} className={directoryStyles.row}>
          <p className={directoryStyles.rowMeta}><StatusText tone={other.tone}>{other.label}</StatusText><time dateTime={vote.date}>{voteDatePl(vote.date)}</time></p>
          <h3><Link href={`/glosowanie/${vote.id}`}>{other.question}</Link></h3>
          {vote.kind !== "ON_LIST" && <p className={directoryStyles.tally}><span><strong>{vote.yes}</strong> za</span><span><strong>{vote.no}</strong> przeciw</span></p>}
        </li>;
      })}</ul>
    </section>}

    <p className={styles.links}>
      <a href={sejmUrl} target="_blank" rel="noopener noreferrer">Wynik na stronie Sejmu</a>
      {processHref && linkedPrint && <Link href={processHref}>Druk nr {linkedPrint.number}</Link>}
      <span>Posiedzenie {header.sitting}, głosowanie nr {header.voting_number}</span>
    </p>
  </main>;
}

const lowerFirst = (text: string) => text.charAt(0).toLocaleLowerCase("pl") + text.slice(1);

function options(data: { options: { name: string; votes: number }[] }) {
  return [...data.options].sort((a, b) => b.votes - a.votes);
}
