"use client";

import Link from "next/link";
import { useDeferredValue, useState } from "react";
import type { Seat } from "@/lib/db/voting";
import { VOTE_LABEL, clubLabel } from "./labels";
import styles from "./vote.module.css";

const plain = (text: string) => text.toLocaleLowerCase("pl").replace(/ł/g, "l").normalize("NFD").replace(/\p{M}/gu, "");
const FIRST = 20;

/** Every MP's vote; the question most readers bring is how their own MP voted. */
export function Roster({ seats }: { seats: Pick<Seat, "mp_id" | "mp_name" | "club_ref" | "vote" | "district_name">[] }) {
  const [query, setQuery] = useState("");
  const [club, setClub] = useState("");
  const [vote, setVote] = useState("");
  const [all, setAll] = useState(false);
  const needle = plain(useDeferredValue(query).trim());
  const clubs = [...new Set(seats.map(seat => seat.club_ref))].sort((a, b) => clubLabel(a).localeCompare(clubLabel(b), "pl"));
  const found = seats.filter(seat => (!club || seat.club_ref === club)
    && (!vote || (vote === "ABSENT" ? seat.vote === "ABSENT" || seat.vote === "EXCUSED" : seat.vote === vote))
    && (!needle || plain(`${seat.mp_name} ${seat.district_name ?? ""}`).includes(needle)));
  const shown = all ? found : found.slice(0, FIRST);
  return <>
    <div className={styles.rosterTools}>
      <input type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder="Nazwisko albo miasto okręgu" aria-label="Szukaj posła po nazwisku albo okręgu" />
      <select value={club} onChange={event => setClub(event.target.value)} aria-label="Klub">
        <option value="">Wszystkie kluby</option>
        {clubs.map(ref => <option key={ref} value={ref}>{clubLabel(ref)}</option>)}
      </select>
      <select value={vote} onChange={event => setVote(event.target.value)} aria-label="Głos">
        <option value="">Wszystkie głosy</option>
        {(["YES", "NO", "ABSTAIN", "ABSENT"] as const).map(value => <option key={value} value={value}>{VOTE_LABEL[value]}</option>)}
      </select>
    </div>
    <p className={styles.note} aria-live="polite">{found.length === 0 ? "Nikt nie pasuje do tych warunków." : `Posłowie: ${found.length}`}</p>
    <ul className={styles.votes}>{shown.map(seat => <li key={seat.mp_id}><Link href={`/posel/${seat.mp_id}`} prefetch={false}>
      <span><strong>{seat.mp_name}</strong><small>{clubLabel(seat.club_ref)}</small></span>
      <span><i data-vote={seat.vote} aria-hidden />{VOTE_LABEL[seat.vote]}</span>
    </Link></li>)}</ul>
    {found.length > shown.length && <button type="button" className={styles.showAll} onClick={() => setAll(true)}>Pokaż wszystkich ({found.length})</button>}
  </>;
}
