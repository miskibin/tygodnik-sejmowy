import type { Metadata } from "next";
import Link from "next/link";
import { DirectoryPage, DirectorySearch, Pager, directoryHref, directoryStyles as styles, readPage, readText } from "@/components/directory/Directory";
import { findActs, getLawOverview, searchLaw, type LawAct } from "@/lib/db/law";
import { fullDatePl } from "@/lib/format/dates-pl";
import { actName, validDate, validEli } from "@/lib/law-types";

export const metadata: Metadata = {
  title: "Teksty ustaw",
  description: "Znajdź ustawę albo konkretny przepis i przeczytaj jego treść.",
  alternates: { canonical: "/prawo" },
};
export const dynamic = "force-dynamic";

function Act({ act }: { act: LawAct }) {
  return <li className={styles.row}>
    <h3><Link href={`/prawo/${act.eli_id}`}>{actName(act.title)}</Link></h3>
    <p className={styles.rowMeta} style={{ marginTop: 6 }}>{act.date && <span>ogłoszona {fullDatePl(act.date)}</span>}{!act.in_force && <span>nie obowiązuje</span>}</p>
  </li>;
}

const shorten = (text: string) => text.length > 420 ? `${text.slice(0, 420).replace(/\s+\S*$/, "")}…` : text;

async function Results({ q, eli, article }: { q: string; eli?: string; article?: string }) {
  const [acts, found] = await Promise.all([q ? findActs(q, 6) : [], searchLaw({ query: q || "przepis", root: eli, article, date: validDate() })]);
  if (acts.length === 0 && found.items.length === 0) return <p className={styles.empty}>Nic nie znaleźliśmy. Baza obejmuje ustawy, bez rozporządzeń, prawa miejscowego i prawa UE. <Link href="/prawo">Zobacz spis ustaw</Link>.</p>;
  return <>
    {acts.length > 0 && <section className={styles.group}>
      <header><h2>Ustawy</h2></header>
      <ul className={styles.list}>{acts.map(act => <Act key={act.eli_id} act={act} />)}</ul>
    </section>}
    {found.items.length > 0 && <section className={styles.group}>
      <header><h2>Przepisy</h2></header>
      <ul className={styles.list}>{found.items.map(unit => <li key={unit.id} className={styles.row}>
        <h3><Link href={unit.url.replace("https://tygodniksejmowy.pl", "")}>{unit.label}, {actName(unit.act_title)}</Link></h3>
        <p className={styles.lead}>{shorten(unit.body)}</p>
        {unit.document_date && <p className={styles.rowMeta} style={{ marginTop: 8 }}><span>tekst z {fullDatePl(unit.document_date)}</span></p>}
      </li>)}</ul>
    </section>}
    <p className={styles.count}>Tekst może nie uwzględniać najnowszych zmian. Przed podjęciem decyzji sprawdź datę dokumentu i źródło.</p>
  </>;
}

async function Overview({ page }: { page: number }) {
  const { codes, recent, pages, future } = await getLawOverview(page);
  return <>
    {page === 1 && codes.length > 0 && <section className={styles.group}>
      <header><h2>Kodeksy</h2></header>
      <ul className="mt-4 grid list-none gap-x-10 gap-y-1 p-0 text-[15px] sm:grid-cols-2">{codes.map(act => <li key={act.eli_id}><Link className="inline-block py-2 underline-offset-4 hover:underline" href={`/prawo/${act.eli_id}`}>{actName(act.title)}</Link></li>)}</ul>
    </section>}
    {page === 1 && future.length > 0 && <section className={styles.group}>
      <header><h2>Wkrótce wejdą w życie</h2></header>
      <ul className={styles.list}>{future.map(act => <li key={act.eli_id} className={styles.row}>
        <p className={styles.rowMeta}><time dateTime={act.entry_into_force}>od {fullDatePl(act.entry_into_force)}</time></p>
        <h3><Link href={`/prawo/${act.eli_id}`}>{actName(act.title)}</Link></h3>
      </li>)}</ul>
      <p className={styles.count}>To daty ogólne. Pojedyncze przepisy mogą zacząć obowiązywać wcześniej albo później.</p>
    </section>}
    <section className={styles.group}>
      <header><h2>Ostatnio ogłoszone</h2></header>
      <ul className={styles.list}>{recent.map(act => <Act key={act.eli_id} act={act} />)}</ul>
    </section>
    <Pager page={page} pages={pages} href={n => directoryHref("/prawo", { strona: n })} />
  </>;
}

export default async function LawPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const q = readText(params.q, 400) || readText(params.title);
  const eli = validEli(readText(params.eli)) ? readText(params.eli) : undefined;
  const article = /^[0-9a-z¹²³⁴⁵⁶⁷⁸⁹⁰]{1,20}$/.test(readText(params.article)) ? readText(params.article) : undefined;
  return <DirectoryPage title="Teksty ustaw">
    <DirectorySearch path="/prawo" query={q} label="Szukaj ustawy lub przepisu" placeholder="Np. kodeks pracy, odstąpienie od umowy" />
    {q.length >= 2 || (eli && article) ? <Results q={q} eli={eli} article={article} /> : <Overview page={readPage(params.strona)} />}
  </DirectoryPage>;
}
