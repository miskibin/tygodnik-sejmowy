import Link from "next/link";
import type { ReactNode } from "react";
import styles from "./directory.module.css";

export { styles as directoryStyles };

type Params = Record<string, string | number | null | undefined>;

/** Build a shareable directory URL; empty values and page 1 are left out. */
export function directoryHref(path: string, params: Params): string {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value == null || value === "" || (key === "strona" && Number(value) <= 1)) continue;
    query.set(key, String(value));
  }
  const text = query.toString();
  return text ? `${path}?${text}` : path;
}

export function readPage(value: string | string[] | undefined): number {
  const page = Number(typeof value === "string" ? value : 1);
  return Number.isSafeInteger(page) && page > 0 ? Math.min(page, 1000) : 1;
}

export function readText(value: string | string[] | undefined, max = 200): string {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

export function DirectoryPage({ title, intro, children }: { title: string; intro?: ReactNode; children: ReactNode }) {
  return <main className={styles.page}>
    <h1>{title}</h1>
    {intro && <p className={styles.intro}>{intro}</p>}
    {children}
  </main>;
}

/** Plain GET form: works without JavaScript and keeps the other filters. */
export function DirectorySearch({ path, query, label, placeholder, keep = {} }: {
  path: string; query: string; label: string; placeholder: string; keep?: Params;
}) {
  return <form role="search" action={path} className={styles.search}>
    {Object.entries(keep).map(([key, value]) => value ? <input key={key} type="hidden" name={key} value={value} /> : null)}
    <input type="search" name="q" aria-label={label} placeholder={placeholder} defaultValue={query} maxLength={200} />
    <button>Szukaj</button>
  </form>;
}

export function DirectoryTabs({ label, tabs }: {
  label: string; tabs: { label: string; href: string; active: boolean; count?: number; mark?: string }[];
}) {
  return <nav aria-label={label} className={styles.tabs}>
    {tabs.map(tab => <Link key={tab.href} href={tab.href} scroll={false} aria-current={tab.active ? "page" : undefined}>
      {tab.mark && <i data-state={tab.mark} aria-hidden />}{tab.label}{tab.count != null && <span>{tab.count.toLocaleString("pl-PL")}</span>}
    </Link>)}
  </nav>;
}

export function StatusText({ tone, children }: { tone: "positive" | "negative" | "waiting" | "neutral"; children: ReactNode }) {
  return <span className={styles.status}><i data-tone={tone} aria-hidden />{children}</span>;
}

export function Pager({ page, pages, href }: { page: number; pages: number; href: (page: number) => string }) {
  if (pages <= 1) return null;
  return <nav aria-label="Strony" className={styles.pager}>
    {page > 1 ? <Link href={href(page - 1)}>← Poprzednia</Link> : <span />}
    <span>Strona {page} z {pages}</span>
    {page < pages ? <Link href={href(page + 1)}>Następna →</Link> : <span />}
  </nav>;
}
