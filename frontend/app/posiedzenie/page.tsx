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
  const topics = sitting.topTopics.slice(0, 4).map(id => TOPICS[id].label);
  return <li className={styles.row}>
    <h2 style={{ marginTop: 0 }}><Link href={planned ? `/posiedzenie/${sitting.sittingNum}` : `/tygodnik/p/${sitting.sittingNum}`}>{dateRangePl(sitting.firstDate, sitting.lastDate)}</Link></h2>
    <p className={styles.rowMeta} style={{ marginTop: 6 }}><span>{sitting.sittingNum}. posiedzenie</span>{topics.length > 0 && <span>{topics.join(", ")}</span>}</p>
  </li>;
}

export default async function SittingsPage() {
  const today = todayWarsaw();
  const sittings = (await getSittingsIndex(10)).filter(s => s.firstDate);
  const planned = sittings.filter(s => s.firstDate > today).sort((a, b) => a.firstDate.localeCompare(b.firstDate));
  const held = sittings.filter(s => s.firstDate <= today);
  const years = [...new Set(held.map(s => s.firstDate.slice(0, 4)))];
  return <DirectoryPage title="Posiedzenia Sejmu">
    {planned.length > 0 && <section className={styles.group}><header><h2>Zaplanowane</h2></header>
      <ul className={styles.list}>{planned.map(s => <Row key={s.sittingNum} sitting={s} planned />)}</ul></section>}
    {years.map(year => <section key={year} className={styles.group}><header><h2>{year}</h2></header>
      <ul className={styles.list}>{held.filter(s => s.firstDate.startsWith(year)).map(s => <Row key={s.sittingNum} sitting={s} planned={false} />)}</ul>
    </section>)}
  </DirectoryPage>;
}
