import Link from "next/link";
import { ClubBadge } from "@/components/clubs/ClubBadge";
import { isUnaffiliated } from "@/lib/clubs/filter";
import type { ClubTally, LinkedVoting } from "@/lib/db/prints";
import { voteDatePl } from "@/lib/format/dates-pl";
import { chronologicalVotings } from "@/lib/process-evidence";
import { voteMeaning } from "@/lib/weekly-stories";
import styles from "./process.module.css";

function VoteRow({ vote, clubs }: { vote: LinkedVoting; clubs: ClubTally[] }) {
  const meaning = voteMeaning({
    id: vote.votingId, voting_number: vote.votingNumber, title: vote.title, date: vote.date,
    topic: vote.topic ?? null, description: vote.description ?? null, short_title: null,
    yes: vote.yes, no: vote.no, abstain: vote.abstain,
    majority_votes: vote.majorityVotes, motion_polarity: vote.motionPolarity, kind: vote.kind,
  });
  return <li>
    <Link href={`/glosowanie/${vote.votingId}`}>
      <strong>{meaning.label}</strong> <small>{voteDatePl(vote.date)}</small>
      <p>{meaning.question}</p>
      {vote.kind !== "ON_LIST" && <p>{vote.yes} za, {vote.no} przeciw, {vote.abstain} wstrzymało się</p>}
    </Link>
    {clubs.length > 0 && <div className={styles.clubs}>{clubs.filter(club => !isUnaffiliated(club.clubShort)).map(club => <div key={club.clubShort}>
      <ClubBadge klub={club.clubShort} tooltip={club.clubName} size="sm" withLabel />
      <span className={styles.clubBar} aria-hidden>
        {[[club.yes, "var(--vote-yes)"], [club.no, "var(--vote-no)"], [club.abstain, "var(--vote-abstain)"]].map(([count, color]) =>
          Number(count) > 0 && <i key={color} style={{ width: `${Number(count) / (club.total || 1) * 100}%`, background: String(color) }} />)}
      </span>
      <span>{club.yes} za, {club.no} przeciw</span>
    </div>)}</div>}
  </li>;
}

/** Newest first; the vote on the whole bill also shows how clubs voted. */
export function Votings({ votings, mainVotingId, votingByClub }: {
  votings: LinkedVoting[]; mainVotingId: number | null; votingByClub: ClubTally[];
}) {
  if (votings.length === 0) return null;
  const main = votings.find(v => v.votingId === mainVotingId);
  const rest = chronologicalVotings(votings.filter(v => v !== main)).reverse();
  const shown = main ? rest.slice(0, 3) : rest.slice(0, 4);
  const hidden = rest.slice(shown.length);
  return <section className={styles.votes}>
    <div className={styles.sectionHead}><h2>Głosowania</h2></div>
    <ul className={styles.voteList}>
      {main && <VoteRow vote={main} clubs={votingByClub} />}
      {shown.map(vote => <VoteRow key={vote.votingId} vote={vote} clubs={[]} />)}
    </ul>
    {hidden.length > 0 && <details className={styles.moreVotes}>
      <summary>Pokaż pozostałe głosowania ({hidden.length})</summary>
      <ul className={styles.voteList}>{hidden.map(vote => <VoteRow key={vote.votingId} vote={vote} clubs={[]} />)}</ul>
    </details>}
  </section>;
}
