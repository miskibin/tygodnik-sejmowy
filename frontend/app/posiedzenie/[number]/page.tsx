import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { DirectoryPage, directoryStyles as styles } from "@/components/directory/Directory";
import { getSittingsIndex } from "@/lib/db/events";
import { getSittingAgenda, type AgendaPoint } from "@/lib/db/sitting-agenda";
import { getWeeklyEdition } from "@/lib/db/weekly-stories";
import { dateRangePl } from "@/lib/format/dates-pl";

export const revalidate = 300;

async function findSitting(raw: string) {
  const number = Number(raw);
  if (!Number.isSafeInteger(number) || number < 1) return null;
  return (await getSittingsIndex(10)).find(s => s.sittingNum === number) ?? null;
}

export async function generateMetadata({ params }: { params: Promise<{ number: string }> }): Promise<Metadata> {
  const sitting = await findSitting((await params).number);
  if (!sitting) return {};
  const dates = dateRangePl(sitting.firstDate, sitting.lastDate);
  return {
    title: `Porządek obrad Sejmu: ${dates}`,
    description: `Czym zajmie się Sejm na ${sitting.sittingNum}. posiedzeniu, ${dates}.`,
    alternates: { canonical: `/posiedzenie/${sitting.sittingNum}` },
  };
}

const GROUPS: [AgendaPoint["kind"], string][] = [
  ["report", "Sprawozdania komisji i możliwe głosowania"], ["first", "Nowe projekty (pierwsze czytanie)"], ["other", "Pozostałe punkty"],
];

export default async function SittingPage({ params }: { params: Promise<{ number: string }> }) {
  const sitting = await findSitting((await params).number);
  if (!sitting) notFound();
  // A sitting that has begun has one page: its weekly edition.
  if (!(await getWeeklyEdition(sitting.term, sitting.sittingNum)).planned) redirect(`/tygodnik/p/${sitting.sittingNum}`);
  const agenda = await getSittingAgenda(sitting.sittingNum, sitting.term);

  return <DirectoryPage title={`Czym zajmie się Sejm ${dateRangePl(sitting.firstDate, sitting.lastDate)}`}
    intro={<>{sitting.sittingNum}. posiedzenie. Porządek obrad może się jeszcze zmienić. <a className="underline underline-offset-4" href={`https://www.sejm.gov.pl/sejm10.nsf/posiedzenie.xsp?view=1&posiedzenie=${sitting.sittingNum}`} target="_blank" rel="noopener noreferrer">Aktualny plan na sejm.gov.pl</a></>}>
    {agenda.length === 0 && <p className={styles.empty}>Sejm nie opublikował jeszcze porządku obrad. <Link href="/posiedzenie">Wszystkie posiedzenia</Link></p>}
    {GROUPS.map(([kind, label]) => {
      const points = agenda.filter(point => point.kind === kind);
      return points.length > 0 && <section key={kind} className={styles.group}>
        <header><h2>{label}</h2></header>
        <ul className={styles.list}>{points.map(point => <li key={point.ord} className={styles.row}>
          <h2 style={{ marginTop: 0 }}>{point.prints[0] ? <Link href={`/proces/${sitting.term}/${encodeURIComponent(point.prints[0])}`}>{point.title}</Link> : point.title}</h2>
          {point.lead && <p className={styles.lead}>{point.lead}</p>}
          {point.prints[0] && <p className={styles.rowMeta} style={{ marginTop: 7 }}>Druk {point.prints[0]}</p>}
        </li>)}</ul>
      </section>;
    })}
  </DirectoryPage>;
}
