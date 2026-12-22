import type { Metadata } from "next";
import Link from "next/link";
import { DirectoryPage, DirectorySearch, Pager, directoryHref, directoryStyles as styles, readPage } from "@/components/directory/Directory";
import { MPAvatarPhoto } from "@/components/tygodnik/MPAvatar";
import { KLUB_LABELS } from "@/lib/atlas/constants";
import { getNotableStatements } from "@/lib/db/statements";
import { fullDatePl } from "@/lib/format/dates-pl";

export const metadata: Metadata = {
  title: "Wypowiedzi",
  description: "Najciekawsze fragmenty debat w Sejmie, od najnowszych, z linkiem do pełnej wypowiedzi.",
  alternates: { canonical: "/mowa" },
};

export default async function StatementsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const page = readPage((await searchParams).strona);
  const { rows, pages } = await getNotableStatements(page);
  return <DirectoryPage title="Wypowiedzi" intro="Fragmenty stenogramów wybrane automatycznie, od najnowszych. To nie jest pełny ani reprezentatywny obraz debaty.">
    <DirectorySearch path="/szukaj" query="" label="Szukaj w wypowiedziach" placeholder="O czym mówiono? Np. szpitale, CPK, matura" keep={{ tab: "statement" }} />
    {rows.length === 0 ? <p className={styles.empty}>Na tej stronie nie ma wypowiedzi. <Link href="/mowa">Wróć do najnowszych</Link>.</p>
      : <ul className={styles.list}>{rows.map(row => <li key={row.id} className={`${styles.row} ${styles.portrait}`}>
        <MPAvatarPhoto name={row.speakerName} photoUrl={row.photoUrl} size={72} />
        <div>
        <blockquote><h2><Link href={`/mowa/${row.id}`}>„{row.viralQuote}”</Link></h2></blockquote>
        <p className={styles.lead}>{[row.speakerName ?? "Mówca nieustalony", row.clubRef ? KLUB_LABELS[row.clubRef] ?? row.clubRef : row.function, row.date && fullDatePl(row.date)].filter(Boolean).join(", ")}</p>
        </div>
      </li>)}</ul>}
    <Pager page={page} pages={pages} href={n => directoryHref("/mowa", { strona: n })} />
  </DirectoryPage>;
}
