import type { Metadata } from "next";
import Link from "next/link";
import {
  DirectoryPage, DirectorySearch, DirectoryTabs, Pager, StatusText,
  directoryHref, directoryStyles as styles, readPage, readText,
} from "@/components/directory/Directory";
import { PhaseSteps } from "@/components/editorial/PhaseSteps";
import { UrlSelect } from "@/components/directory/UrlSelect";
import { getProcessDirectory, PROCESS_PAGE_SIZE, type ProcessKind, type ProcessPhase } from "@/lib/db/process-directory";
import { fullDatePl } from "@/lib/format/dates-pl";
import { authorLabel, idleText, PHASE_LABEL, phaseTone } from "@/lib/process-status";
import { TOPICS, TOPIC_IDS, type TopicId } from "@/lib/topics";

export const metadata: Metadata = {
  title: "Ustawy i uchwały",
  description: "Co dzieje się z każdą ustawą w Sejmie: na jakim jest etapie, co zmienia i od kiedy nic się nie dzieje.",
  alternates: { canonical: "/proces" },
};

const PHASE_PARAM: Record<string, ProcessPhase> = {
  sejm: "sejm", senat: "senate", prezydent: "president", zakonczone: "done", odrzucone: "closed",
};
const KIND_PARAM: Record<string, ProcessKind | null> = {
  ustawy: "bill", uchwaly: "resolution", inne: "other", wszystko: null,
};
const KIND_LABEL: Record<string, string> = {
  ustawy: "Ustawy", uchwaly: "Uchwały", inne: "Sprawozdania, informacje i wybory", wszystko: "Wszystkie dokumenty",
};

export default async function ProcesIndexPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const q = readText(params.q);
  const rawKind = readText(params.typ);
  // A search should not silently miss a resolution, so it covers every type.
  const typ = rawKind in KIND_PARAM ? rawKind : q ? "wszystko" : "ustawy";
  const rawPhase = readText(params.etap);
  const etap = rawPhase in PHASE_PARAM ? rawPhase : "";
  const rawTopic = readText(params.temat);
  const temat = (TOPIC_IDS as string[]).includes(rawTopic) ? rawTopic as TopicId : null;
  const bezRuchu = params.bezruchu === "1";
  const page = readPage(params.strona);
  const { rows, total, counts } = await getProcessDirectory({
    query: q, kind: KIND_PARAM[typ], phase: PHASE_PARAM[etap] ?? null, topic: temat, stalled: bezRuchu, page,
  });

  const current = { q, typ: rawKind in KIND_PARAM ? rawKind : null, etap, temat, bezruchu: bezRuchu ? "1" : null };
  const href = (change: Record<string, string | number | null>) => directoryHref("/proces", { ...current, ...change });
  const all = Object.values(counts).reduce((a, b) => a + b, 0);

  return <DirectoryPage title="Ustawy i uchwały" intro="Sprawdź, na jakim etapie jest projekt i co ma zmienić.">
    <DirectorySearch path="/proces" query={q} label="Szukaj ustawy" placeholder="Np. czynsz, emerytura, prawo jazdy albo numer druku"
      keep={{ typ: current.typ, etap, temat, bezruchu: current.bezruchu }} />
    <div className={styles.filters}>
      <DirectoryTabs label="Etap prac" tabs={[
        { label: "Wszystkie", href: href({ etap: null, strona: null }), active: !etap, count: all },
        ...Object.entries(PHASE_PARAM).map(([id, phase]) => ({
          label: PHASE_LABEL[phase], href: href({ etap: id, strona: null }), active: etap === id, count: counts[phase],
        })),
      ]} />
      <div className={styles.selects}>
        <UrlSelect label="Rodzaj dokumentu" value={href({ typ, strona: null })}
          options={Object.entries(KIND_LABEL).map(([id, label]) => ({ label, href: href({ typ: id, strona: null }) }))} />
        <UrlSelect label="Temat" value={href({ temat, strona: null })}
          options={[{ label: "Każdy temat", href: href({ temat: null, strona: null }) },
            ...TOPIC_IDS.map(id => ({ label: TOPICS[id].label, href: href({ temat: id, strona: null }) }))]} />
        <Link href={href({ bezruchu: bezRuchu ? null : "1", etap: null, strona: null })}>
          {bezRuchu ? "Pokaż też te, nad którymi trwają prace" : "Bez ruchu od pół roku"}
        </Link>
      </div>
    </div>
    {rows.length === 0 ? <p className={styles.empty}>
      Nic nie pasuje do tych filtrów. <Link href="/proces">Pokaż wszystkie ustawy</Link>
      {q && <> albo <Link href={directoryHref("/szukaj", { q })}>szukaj „{q}” w całym serwisie</Link></>}.
    </p> : <ul className={styles.list}>
      {rows.map(row => {
        const idle = idleText(row);
        const author = authorLabel(row);
        return <li key={row.id} className={`${styles.row} ${styles.split}`}>
          <div>
          <p className={styles.rowMeta}>
            <StatusText tone={phaseTone(row.phase)}>{row.status_label}</StatusText>
            {row.last_date && <time dateTime={row.last_date}>{fullDatePl(row.last_date)}</time>}
            {idle && <span>{idle}</span>}
          </p>
          <h2><Link href={`/proces/${row.term}/${encodeURIComponent(row.number)}`}>{row.headline}</Link></h2>
          {(row.lead || row.headline !== row.title) && <p className={styles.lead}>{row.lead || row.title}</p>}
          <p className={styles.rowMeta} style={{ marginTop: 9 }}>
            {author && <span>{author}</span>}<span>Druk {row.number}</span>
          </p>
          </div>
          <PhaseSteps phase={row.phase} compact />
        </li>;
      })}
    </ul>}
    <Pager page={page} pages={Math.ceil(total / PROCESS_PAGE_SIZE)} href={target => href({ strona: target })} />
  </DirectoryPage>;
}
