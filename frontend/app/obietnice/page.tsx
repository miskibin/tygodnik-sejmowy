import type { Metadata } from "next";
import Link from "next/link";
import { DirectoryPage, DirectorySearch, DirectoryTabs, Pager, StatusText, directoryHref, directoryStyles as styles, readPage, readText } from "@/components/directory/Directory";
import { UrlSelect } from "@/components/directory/UrlSelect";
import { getPromises, type CampaignPromise, type PromiseState } from "@/lib/db/promises";
import { partyLabel } from "@/lib/db/promises-shared";
import { phaseTone } from "@/lib/process-status";
import { pluralPl } from "@/lib/format/relative-pl";

export const metadata: Metadata = {
  title: "Obietnice wyborcze",
  description: "Obietnice z kampanii 2023 i projekty ustaw, które się z nimi wiążą.",
  alternates: { canonical: "/obietnice" },
};

const PAGE_SIZE = 25;
const STATES: [PromiseState, string][] = [["enacted", "Jest uchwalony projekt"], ["progress", "Projekt w toku"], ["stopped", "Projekt zatrzymany"], ["none", "Bez projektu"]];
const ORDER: PromiseState[] = ["enacted", "progress", "stopped", "none"];
const fold = (text: string) => text.toLocaleLowerCase("pl").normalize("NFD").replace(/\p{M}/gu, "").replaceAll("ł", "l");

function Row({ promise }: { promise: CampaignPromise }) {
  const shown = promise.bills.slice(0, 3);
  return <li className={styles.row}>
    <p className={styles.rowMeta}><span>{partyLabel(promise.party)}</span></p>
    <h2><Link href={`/obietnice/${promise.party}/${promise.slug}`}>{promise.title}</Link></h2>
    {shown.length === 0 && <p className={styles.lead}>Nie znaleźliśmy projektu w Sejmie, który się z tym wiąże.</p>}
    {shown.map(bill => <p key={bill.number} className={styles.lead}>
      {bill.phase && bill.status && <><StatusText tone={bill.status === "Weto prezydenta" ? "negative" : phaseTone(bill.phase)}>{bill.status}</StatusText>: </>}{bill.title}
    </p>)}
    {promise.bills.length > shown.length && <p className={styles.lead}>i {promise.bills.length - shown.length} {pluralPl(promise.bills.length - shown.length, ["inny projekt", "inne projekty", "innych projektów"])}</p>}
  </li>;
}

export default async function PromisesPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const all = await getPromises();
  const q = readText(params.q);
  // `parties` is the parameter of older shared links.
  const party = readText(params.partia) || readText(params.parties).split(",")[0];
  const state = STATES.find(([id]) => id === readText(params.stan))?.[0] ?? null;
  const words = fold(q).split(/\s+/).filter(Boolean);
  const matching = all.filter(p => (!party || p.party === party) && words.every(word => fold(`${p.title} ${p.quote ?? ""}`).includes(word)));
  const rows = matching.filter(p => !state || p.state === state)
    .sort((a, b) => ORDER.indexOf(a.state) - ORDER.indexOf(b.state) || a.title.localeCompare(b.title, "pl"));
  const pages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const page = Math.min(readPage(params.strona), pages);
  const href = (change: Record<string, string | number | null>) => directoryHref("/obietnice", { q, partia: party, stan: state, ...change });
  const parties = [...new Set(all.map(p => p.party))].sort((a, b) => partyLabel(a).localeCompare(partyLabel(b), "pl"));

  return <DirectoryPage title="Obietnice wyborcze" intro="Obietnice z kampanii 2023 i projekty, które się z nimi wiążą. Powiązania ustala AI na podstawie treści dokumentów. Uchwalony projekt nie zawsze oznacza, że cała obietnica została spełniona.">
    <DirectorySearch path="/obietnice" query={q} label="Szukaj obietnicy" placeholder="Np. mieszkania, składka zdrowotna, szkoła" keep={{ partia: party, stan: state }} />
    <div className={styles.filters}>
      {matching.length > 0 && <div className={styles.share} aria-hidden>{STATES.map(([id]) => <i key={id} data-state={id} style={{ flexGrow: matching.filter(p => p.state === id).length }} />)}</div>}
      <DirectoryTabs label="Co się dzieje w Sejmie" tabs={[
        { label: "Wszystkie", count: matching.length, active: !state, href: href({ stan: null }) },
        ...STATES.map(([id, label]) => ({ label, count: matching.filter(p => p.state === id).length, active: state === id, mark: id, href: href({ stan: id }) })),
      ]} />
      <div className={styles.selects}><UrlSelect label="Partia" value={href({})} options={[{ href: href({ partia: "" }), label: "Wszystkie partie" },
        ...parties.map(code => ({ href: href({ partia: code }), label: partyLabel(code) }))]} /></div>
    </div>
    {rows.length === 0 ? <p className={styles.empty}>Nie ma obietnic pasujących do wybranych kryteriów. <Link href="/obietnice">Pokaż wszystkie</Link>.</p>
      : <ul className={styles.list}>{rows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE).map(p => <Row key={p.id} promise={p} />)}</ul>}
    <Pager page={page} pages={pages} href={n => href({ strona: n })} />
  </DirectoryPage>;
}
