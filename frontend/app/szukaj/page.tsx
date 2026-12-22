import type { Metadata } from "next";
import Link from "next/link";
import { DirectoryPage, DirectorySearch, DirectoryTabs, directoryHref, directoryStyles as styles, readText } from "@/components/directory/Directory";
import { Highlight } from "@/components/directory/Highlight";
import { ftsSearch } from "@/lib/db/fts-search";
import { FTS_KIND_LABEL, FTS_KINDS, type FtsHit, type FtsKind } from "@/lib/db/fts-types";

export const metadata: Metadata = {
  title: "Szukaj",
  description: "Szukaj ustaw, głosowań, posłów, komisji, obietnic i wypowiedzi z Sejmu.",
  alternates: { canonical: "/szukaj" },
  robots: { index: false },
};

const EXAMPLES = ["mieszkania", "emerytury", "podatki", "szpitale", "prawo jazdy"];

function Hit({ hit }: { hit: FtsHit }) {
  return <li className={styles.row}>
    <h2 style={{ marginTop: 0 }}><Link href={hit.href}>{hit.label}</Link></h2>
    {hit.headline && hit.headline !== hit.label && <p className={styles.lead}><Highlight text={hit.headline} /></p>}
    {hit.meta && <p className={styles.rowMeta} style={{ marginTop: 7 }}>{hit.meta}</p>}
  </li>;
}

export default async function SearchPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const q = readText(params.q);
  const requested = readText(params.tab);
  const kind = (FTS_KINDS as string[]).includes(requested) ? requested as FtsKind : null;
  let hits: FtsHit[] = [];
  let failed = false;
  if (q.length >= 2) {
    try {
      hits = await ftsSearch(q, kind ?? "all", kind ? 60 : 30);
    } catch (error) {
      console.error("[/szukaj]", error);
      failed = true;
    }
  }
  const href = (tab: FtsKind | null) => directoryHref("/szukaj", { q, tab });

  return <DirectoryPage title={q ? `Wyniki dla „${q}”` : "Szukaj"}>
    <DirectorySearch path="/szukaj" query={q} label="Szukaj w serwisie" placeholder="Temat, ustawa, nazwisko posła" keep={{ tab: kind }} />
    {q.length >= 2 ? <div className={styles.filters}>
      <DirectoryTabs label="Rodzaj wyników" tabs={[
        { label: "Wszystko", href: href(null), active: !kind },
        ...(["print", "voting", "mp", "statement", "committee", "promise"] as FtsKind[]).map(id => ({ label: FTS_KIND_LABEL[id], href: href(id), active: kind === id })),
      ]} />
    </div> : <p className={styles.empty}>
      Na przykład: {EXAMPLES.map((example, index) => <span key={example}>{index > 0 && ", "}<Link href={directoryHref("/szukaj", { q: example })}>{example}</Link></span>)}.
    </p>}
    {failed && <p className={styles.empty} role="alert">Wyszukiwarka chwilowo nie działa. Spróbuj ponownie za chwilę.</p>}
    {q.length >= 2 && !failed && hits.length === 0 && <p className={styles.empty}>
      Nic nie znaleziono{kind ? <> w tej grupie. <Link href={href(null)}>Pokaż wszystkie wyniki</Link></> : ". Spróbuj krótszego hasła albo innego słowa"}.
    </p>}
    {kind ? <ul className={styles.list}>{hits.map(hit => <Hit key={hit.id} hit={hit} />)}</ul>
      : FTS_KINDS.map(id => {
        const group = hits.filter(hit => hit.kind === id);
        return group.length > 0 && <section key={id} className={styles.group} aria-labelledby={`grupa-${id}`}>
          <header><h2 id={`grupa-${id}`}>{FTS_KIND_LABEL[id]}</h2><Link href={href(id)}>Pokaż więcej</Link></header>
          <ul className={styles.list}>{group.map(hit => <Hit key={hit.id} hit={hit} />)}</ul>
        </section>;
      })}
    {q.length >= 2 && <p className={styles.count}><Link href={directoryHref("/prawo", { q })}>Szukaj „{q}” w treści ustaw</Link></p>}
  </DirectoryPage>;
}
