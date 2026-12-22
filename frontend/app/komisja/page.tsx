import type { Metadata } from "next";
import Link from "next/link";
import { DirectoryPage, directoryStyles as styles } from "@/components/directory/Directory";
import { getCommitteeActivity, getCommitteeList, type CommitteeType } from "@/lib/db/committees";
import { fullDatePl } from "@/lib/format/dates-pl";
import { pluralPl } from "@/lib/format/relative-pl";

// Without this the page is frozen at build time and misses the nightly update.
export const revalidate = 1800;

export const metadata: Metadata = {
  title: "Komisje sejmowe",
  description: "Czym zajmują się komisje Sejmu, kto w nich zasiada i kiedy ostatnio się zebrały.",
  alternates: { canonical: "/komisja" },
};

const GROUPS: [CommitteeType, string][] = [
  ["STANDING", "Komisje stałe"], ["INVESTIGATIVE", "Komisje śledcze"],
  ["EXTRAORDINARY", "Komisje nadzwyczajne"], [null, "Pozostałe"],
];

export default async function CommitteesPage() {
  const [committees, activity] = await Promise.all([getCommitteeList(), getCommitteeActivity()]);
  return <DirectoryPage title="Komisje sejmowe" intro="W komisjach posłowie omawiają projekty ustaw, zanim zagłosuje nad nimi cały Sejm.">
    {GROUPS.map(([type, label]) => {
      const items = committees.filter(c => c.type === type);
      return items.length > 0 && <section key={label} className={styles.group}>
        <header><h2>{label}</h2></header>
        <ul className={styles.list}>{items.map(c => {
          const a = activity.get(c.id);
          return <li key={c.id} className={styles.row}>
            <h3><Link href={`/komisja/${c.id}`}>{c.name}</Link></h3>
            <p className={styles.rowMeta}>{a?.lastDate
              ? <><span>Ostatnie posiedzenie: {fullDatePl(a.lastDate)}</span>{a.last30d > 0 && <span>{a.last30d} {pluralPl(a.last30d, ["posiedzenie", "posiedzenia", "posiedzeń"])} w ostatnich 30 dniach</span>}</>
              : "Brak odnotowanych posiedzeń"}</p>
          </li>;
        })}</ul>
      </section>;
    })}
  </DirectoryPage>;
}
