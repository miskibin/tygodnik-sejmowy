import Link from "next/link";
import { notFound } from "next/navigation";
import { getStatementDetail, getRelatedStatements, type StatementDetail } from "@/lib/db/statements";
import { StatementHero } from "@/components/statement/StatementHero";
import { ViralQuote } from "@/components/statement/ViralQuote";
import { AnnotatedTranscript } from "@/components/statement/AnnotatedTranscript";
import { StatementContextStrip } from "@/components/statement/StatementContextStrip";
import { NotFoundPage } from "@/components/chrome/NotFoundPage";
import { directoryStyles as styles } from "@/components/directory/Directory";
import { fullDatePl } from "@/lib/format/dates-pl";
import mpStyles from "../../posel/posel.module.css";


export default async function StatementPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id: raw } = await params;
  const id = Number(raw);
  if (!Number.isFinite(id) || id <= 0) notFound();

  // Fail closed: any DB / network error surfaces as branded 404 rather than
  // a Next.js error page. The user-reported breakage on /mowa/84534 was a
  // statement-row that exists but has body_text=NULL — old code routed that
  // to notFound(). Now: render hero + "treść niedostępna" placeholder.
  let s: StatementDetail | null = null;
  try {
    s = await getStatementDetail(id);
  } catch (err) {
    console.error("[/mowa/[id]] getStatementDetail failed", { id, err });
    return (
      <NotFoundPage
        entity="Wypowiedź"
        gender="f"
        id={id}
        message="Nie udało się załadować wypowiedzi. Spróbuj odświeżyć stronę lub wrócić do listy."
        backLink={{ href: "/mowa", label: "Wróć do listy wypowiedzi →" }}
      />
    );
  }
  if (!s) notFound();

  const hasBody = !!s.bodyText && s.bodyText.trim().length > 0;

  // Related-speeches is best-effort. If it throws (rare — same supabase
  // connection as the detail fetch), render the page without it.
  let related: Awaited<ReturnType<typeof getRelatedStatements>> = [];
  try {
    related = await getRelatedStatements(s.mpId, s.topicTags, s.id, 3);
  } catch (err) {
    console.error("[/mowa/[id]] getRelatedStatements failed", { id, err });
  }


  return <main className={styles.page}>
    <Link className={mpStyles.back} href="/mowa">← Wypowiedzi</Link>
    <StatementHero
      speakerName={s.speakerName} fn={s.function} klub={s.clubRef}
      district={s.mpDistrictNum} districtName={s.mpDistrictName} mpId={s.mpId} photoUrl={s.mpPhotoUrl}
      topicTags={s.topicTags} date={s.startDatetime ?? s.dayDate} proceedingNumber={s.proceedingNumber} dayIdx={s.dayIdx}
    />
    {s.summaryOneLine && <p className={styles.intro} style={{ fontSize: 18 }}>{s.summaryOneLine}</p>}
    {s.viralQuote && <ViralQuote
      quote={s.viralQuote} speakerName={s.speakerName} photoUrl={s.mpPhotoUrl} mpId={s.mpId} clubRef={s.clubRef}
      proceedingNumber={s.proceedingNumber} dayIdx={s.dayIdx} dayDate={s.dayDate}
    />}
    {s.printRefs.length > 0 && <section className={styles.group}>
      <header><h2>Mowa o tych projektach</h2></header>
      <ul className={styles.list}>{s.printRefs.map(p => <li key={`${p.printTerm}-${p.printNumber}`} className={styles.row}>
        <h3><Link href={`/proces/${p.printTerm}/${encodeURIComponent(p.printNumber)}`}>{p.shortTitle || `Druk nr ${p.printNumber}`}</Link></h3>
      </li>)}</ul>
    </section>}
    <section className={styles.group}>
      <header><h2>Pełna wypowiedź</h2>{s.transcriptUrl && <a href={s.transcriptUrl} target="_blank" rel="noopener noreferrer">Stenogram dnia (PDF)</a>}</header>
      {hasBody ? <AnnotatedTranscript bodyText={s.bodyText} viralQuote={s.viralQuote} keyClaims={s.keyClaims} />
        : <p role="status" className={styles.empty}>Sejm nie opublikował jeszcze tekstu tej wypowiedzi.</p>}
    </section>
    {s.contextStrip.length > 1 && <section className={styles.group}>
      <header><h2>Przed i po tej wypowiedzi</h2></header>
      <StatementContextStrip items={s.contextStrip} />
    </section>}
    {related.length > 0 && <section className={styles.group}>
      <header><h2>Inne wypowiedzi: {s.speakerName}</h2>{s.mpId && <Link href={`/posel/${s.mpId}?widok=wystapienia`}>Wszystkie</Link>}</header>
      <ul className={styles.list}>{related.map(item => <li key={item.id} className={styles.row}>
        <p className={styles.rowMeta}>{fullDatePl(item.date)}</p>
        <h3><Link href={`/mowa/${item.id}`}>{item.summaryOneLine || item.viralQuote || "Wypowiedź na posiedzeniu"}</Link></h3>
      </li>)}</ul>
    </section>}
    <p className={styles.count}>Tekst pochodzi ze stenogramu Sejmu. Streszczenie, temat i wybór cytatu przygotował model językowy.</p>
  </main>;
}
