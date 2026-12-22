import Link from "next/link";
import type { LinkedCommitteeSitting } from "@/lib/db/prints";
import { fullDatePl } from "@/lib/format/dates-pl";
import styles from "./process.module.css";

/** Committee sittings with this document on the agenda; stages alone are in the timeline. */
export function Committees({ committeeSittings }: { committeeSittings: LinkedCommitteeSitting[] }) {
  if (committeeSittings.length === 0) return null;
  return <section className={styles.committees}>
    <div className={styles.sectionHead}><h2>Posiedzenia komisji</h2></div>
    <ul className={styles.voteList}>{committeeSittings.map(sitting => <li key={sitting.sittingId}>
      <strong>{sitting.committeeId ? <Link href={`/komisja/${sitting.committeeId}`} style={{ display: "inline" }}>{sitting.committeeName || sitting.committeeCode}</Link> : sitting.committeeName || sitting.committeeCode}</strong>
      <p>{[sitting.date && fullDatePl(sitting.date), sitting.status === "PLANNED" && "zaplanowane"].filter(Boolean).join(" · ")}
        {sitting.videoPlayerLink && <> · <a href={sitting.videoPlayerLink} target="_blank" rel="noopener noreferrer" style={{ display: "inline", textDecoration: "underline" }}>nagranie</a></>}</p>
    </li>)}</ul>
  </section>;
}
