import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { DirectoryPage, StatusText, directoryHref, directoryStyles as styles } from "@/components/directory/Directory";
import { MarkdownText } from "@/components/text/MarkdownText";
import { getPromise, type PromiseBill } from "@/lib/db/promises";
import { partyLabel } from "@/lib/db/promises-shared";
import { fullDatePl } from "@/lib/format/dates-pl";
import { phaseTone } from "@/lib/process-status";

type Props = { params: Promise<{ party: string; slug: string }> };
const load = cache(getPromise);

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { party, slug } = await params;
  const promise = await load(party, slug);
  return promise ? { title: `${promise.title} (${partyLabel(promise.party)})`, alternates: { canonical: `/obietnice/${promise.party}/${promise.slug}` } } : {};
}

function Bill({ bill }: { bill: PromiseBill }) {
  return <li className={styles.row}>
    <p className={styles.rowMeta}>
      {bill.phase && bill.status && <StatusText tone={bill.status === "Weto prezydenta" ? "negative" : phaseTone(bill.phase)}>{bill.status}</StatusText>}
      {bill.date && <time dateTime={bill.date}>{fullDatePl(bill.date)}</time>}
    </p>
    <h3><Link href={`/proces/10/${bill.number}`}>{bill.title}</Link></h3>
    {bill.rationale && <p className={styles.lead}><MarkdownText text={bill.rationale} /></p>}
  </li>;
}

const normal = (text: string) => text.toLocaleLowerCase("pl").replace(/[\s.…]+/g, " ").trim();

export default async function PromisePage({ params }: Props) {
  const { party, slug } = await params;
  const promise = await load(party, slug);
  if (!promise) notFound();
  const confirmed = promise.bills.filter(b => b.confirmed);
  const possible = promise.bills.filter(b => !b.confirmed);
  const quote = promise.quote && !normal(promise.quote).startsWith(normal(promise.title)) && !normal(promise.title).startsWith(normal(promise.quote)) ? promise.quote : null;

  return <DirectoryPage title={promise.title} intro={<>
    <Link className="underline underline-offset-4" href={directoryHref("/obietnice", { partia: promise.party })}>{partyLabel(promise.party)}</Link>
    {promise.year && `, kampania ${promise.year}`}
    {promise.sourceUrl && <> · <a className="underline underline-offset-4" href={promise.sourceUrl} target="_blank" rel="noopener noreferrer">źródło obietnicy</a></>}
  </>}>
    {quote && <blockquote className={styles.lead}>„{quote}”</blockquote>}
    {confirmed.length === 0 && <p className={styles.empty}>Nie znaleźliśmy w Sejmie projektu, który wyraźnie realizuje tę obietnicę. Nie wyklucza to działań poza Sejmem, na przykład rozporządzeń.</p>}
    {confirmed.length > 0 && <section className={styles.group}>
      <header><h2>Powiązane projekty</h2></header>
      <ul className={styles.list}>{confirmed.map(b => <Bill key={b.number} bill={b} />)}</ul>
    </section>}
    {possible.length > 0 && <details className={styles.more}>
      <summary>Projekty o podobnym temacie, niepewne powiązanie ({possible.length})</summary>
      <ul>{possible.map(b => <li key={b.number}><Link href={`/proces/10/${b.number}`}>{b.title}{b.status && <span>{b.status}</span>}</Link></li>)}</ul>
    </details>}
    <p className={styles.count}>Powiązania ustala AI na podstawie treści dokumentów. Uchwalony projekt nie zawsze oznacza, że cała obietnica została spełniona.</p>
  </DirectoryPage>;
}
