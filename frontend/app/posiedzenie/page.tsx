import type { Metadata } from "next";
import Link from "next/link";
import { DirectoryPage, directoryStyles as styles } from "@/components/directory/Directory";
import { getSittingsIndex } from "@/lib/db/events";
import type { SittingInfo } from "@/lib/events-types";
import { dateRangePl, todayWarsaw } from "@/lib/format/dates-pl";
import { TOPICS } from "@/lib/topics";

export const revalidate = 300;

export const metadata: Metadata = {
  title: "Posiedzenia Sejmu",
  description: "Terminy i porządek obrad najbliższych posiedzeń oraz omówienia wszystkich dotychczasowych.",
  alternates: { canonical: "/posiedzenie" },
};

function Row({ sitting, planned }: { sitting: SittingInfo; planned: boolean }) {
  const topics = sitting.topTopics.slice(0, 3).map(id => TOPICS[id].label);
  return <li className={styles.tile}><Link href={planned ? `/posiedzenie/${sitting.sittingNum}` : `/tygodnik/p/${sitting.sittingNum}`}>
    <h3>{dateRangePl(sitting.firstDate, sitting.lastDate)}</h3>
    <p>{sitting.sittingNum}. posiedzenie</p>{topics.length > 0 && <p>{topics.join(", ")}</p>}
  </Link></li>;
}

export default async function SittingsPage() {
  const today = todayWarsaw();
  const sittings = (await getSittingsIndex(10)).filter(s => s.firstDate);
  const planned = sittings.filter(s => s.firstDate > today).sort((a, b) => a.firstDate.localeCompare(b.firstDate));
  const held = sittings.filter(s => s.firstDate <= today);
  const years = [...new Set(held.map(s => s.firstDate.slice(0, 4)))];
  return <DirectoryPage title="Posiedzenia Sejmu">
    {planned.length > 0 && <section className={styles.group}><header><h2>Zaplanowane</h2></header>
      <ul className={styles.years}>{planned.map(s => <Row key={s.sittingNum} sitting={s} planned />)}</ul></section>}
    {years.map(year => <section key={year} className={styles.group}><header><h2>{year}</h2></header>
      <ul className={styles.years}>{held.filter(s => s.firstDate.startsWith(year)).map(s => <Row key={s.sittingNum} sitting={s} planned={false} />)}</ul>
    </section>)}
  </DirectoryPage>;
}
