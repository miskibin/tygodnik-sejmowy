import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense, type ReactNode } from "react";
import { ClubBadge } from "@/components/clubs/ClubBadge";
import { DirectoryTabs, directoryHref, directoryStyles as styles, readPage, readText } from "@/components/directory/Directory";
import { getClubName, getMp, getMpStats } from "@/lib/db/mps";
import { getMpOfficeExpenses, getMpOfficeExpenseSummary } from "@/lib/db/posel-tabs";
import { fullDatePl } from "@/lib/format/dates-pl";
import { HashTab } from "./_components/HashTab";
import { ActivityPanel, PromisesPanel, QuestionsPanel, StatementsPanel, VotesPanel } from "./_components/panels";
import { Tab5OfficeExpensesPanel } from "./_components/Tab5OfficeExpensesPanel";
import mpStyles from "../posel.module.css";

const PLN_INT = new Intl.NumberFormat("pl-PL", {
  style: "currency",
  currency: "PLN",
  maximumFractionDigits: 0,
});

export async function generateMetadata({
  params,
}: { params: Promise<{ mpId: string }> }): Promise<Metadata> {
  const { mpId: raw } = await params;
  const mpId = Number(raw);
  if (!Number.isFinite(mpId)) return {};
  const mp = await getMp(mpId);
  if (!mp) return {};
  // Fetch expenses summary in parallel — adds one cheap query but materially
  // improves SEO for "ile wydał poseł X" search intent.
  const [clubName, expSummary] = await Promise.all([
    getClubName(mp.clubRef),
    getMpOfficeExpenseSummary(mpId).catch(() => null),
  ]);
  const role = mp.active ? "Mandat w Sejmie X kadencji" : "Mandat wygasł";
  const club = clubName ?? mp.clubRef ?? "klub bezpartyjny";
  const district = mp.districtNum ? ` · okręg ${mp.districtNum}` : "";

  // SEO: when we have verified expense data, lead the description with the
  // amount + year ("wydał X zł na biuro w 2025"). Polish search queries
  // along the lines of "ile wydał poseł", "wydatki biura X", "sprawozdanie
  // ryczałtowe" then surface this page with the number visible in SERP.
  const isVerifiedExp = expSummary && expSummary.dataConfidence === "verified";
  const expClause = isVerifiedExp
    ? `Wydatki biura poselskiego w ${expSummary!.year} r.: ${PLN_INT.format(expSummary!.totalSpent)}. `
    : "";
  const titleSuffix = isVerifiedExp
    ? `${PLN_INT.format(expSummary!.totalSpent)} wydatków biura ${expSummary!.year}`
    : "głosy, wystąpienia i interpelacje";
  const desc =
    `${expClause}${role} · ${club}${district}. ` +
    "Obecność, głosowania, interpelacje, wystąpienia i wydatki biura.";

  const path = `/posel/${mpId}`;
  const fullTitle = `${mp.firstLastName} — ${titleSuffix}`;

  return {
    title: fullTitle,
    description: desc,
    alternates: { canonical: path },
    openGraph: {
      title: fullTitle,
      description: desc,
      url: path,
      type: "profile",
      images: mp.photoUrl ? [{ url: mp.photoUrl }] : undefined,
    },
    twitter: {
      card: "summary_large_image",
      title: fullTitle,
      description: desc,
      images: mp.photoUrl ? [mp.photoUrl] : undefined,
    },
  };
}

async function Expenses({ mpId, name, club }: { mpId: number; name: string; club: string | null }) {
  return <Tab5OfficeExpensesPanel report={await getMpOfficeExpenses(mpId)} mpId={mpId} mpName={name} klubRef={club} />;
}

const VIEWS = [["", "Ostatnia aktywność"], ["glosowania", "Głosowania"], ["interpelacje", "Interpelacje"], ["wystapienia", "Wystąpienia"], ["obietnice", "Obietnice partii"], ["wydatki", "Wydatki biura"]] as const;

export default async function MpPage({ params, searchParams }: {
  params: Promise<{ mpId: string }>; searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ mpId: raw }, query] = await Promise.all([params, searchParams]);
  const mpId = Number(raw);
  if (!Number.isSafeInteger(mpId) || mpId <= 0) notFound();
  const mp = await getMp(mpId);
  if (!mp) notFound();
  const [clubName, stats, expSummary] = await Promise.all([
    getClubName(mp.clubRef), getMpStats(mpId), getMpOfficeExpenseSummary(mpId).catch(() => null),
  ]);
  const view = VIEWS.find(([id]) => id === readText(query.widok))?.[0] ?? "";
  const page = readPage(query.strona);
  const path = `/posel/${mpId}`;
  const number = (value: number) => value.toLocaleString("pl-PL");

  // Schema.org Person + the year's office-expense total exposed as
  // additionalProperty. Google/Bing pick this up for the Knowledge Graph
  // and for richer SERP snippets — letting "ile wydał poseł X" queries
  // hit our page with the actual number visible.
  const ldJson: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "Person",
    name: mp.firstLastName,
    jobTitle: mp.active ? "Poseł na Sejm RP" : undefined,
    affiliation: clubName ? { "@type": "Organization", name: clubName } : undefined,
    image: mp.photoUrl ?? undefined,
    url: `https://tygodniksejmowy.pl/posel/${mpId}`,
    nationality: "PL",
  };
  if (expSummary && expSummary.dataConfidence === "verified") {
    ldJson.additionalProperty = [
      {
        "@type": "PropertyValue",
        name: `Wydatki biura poselskiego ${expSummary.year}`,
        value: expSummary.totalSpent,
        unitText: "PLN",
        description: `Łączne wydatki z ryczałtu na prowadzenie biura poselskiego w ${expSummary.year} r., wg sprawozdania zatwierdzonego przez Prezydium Sejmu.`,
      },
    ];
  }

  // Escape `<` so a stray `</script>` in any string field (MP name from DB,
  // club name, …) can't break out of the script element. Same defensive
  // pattern as app/jak-powstaje-ustawa/page.tsx.
  const ldJsonHtml = JSON.stringify(ldJson).replace(/</g, "\\u003c");

  const facts: [string, string][] = [
    ...(stats.attendancePct != null ? [[`${number(stats.attendancePct)}%`, `obecności na głosowaniach (${number(stats.attendanceCount)} z ${number(stats.attendanceTotal)})`] as [string, string]] : []),
    ...(stats.loyaltyPct != null ? [[`${number(stats.loyaltyPct)}%`, "głosów takich jak większość klubu"] as [string, string]] : []),
    [number(stats.statementCount), "wystąpień na posiedzeniach Sejmu"],
    [number(stats.questionCount), "interpelacji i zapytań"],
  ];
  const panels: Record<string, ReactNode> = {
    "": <ActivityPanel mpId={mpId} />,
    glosowania: <VotesPanel mpId={mpId} dissent={readText(query.glosy) === "wbrew"} page={page} />,
    interpelacje: <QuestionsPanel mpId={mpId} page={page} />,
    wystapienia: <StatementsPanel mpId={mpId} total={stats.statementCount} page={page} />,
    obietnice: <PromisesPanel mpId={mpId} />,
    wydatki: <div className={mpStyles.panel}><Expenses mpId={mpId} name={mp.firstLastName} club={mp.clubRef ?? null} /></div>,
  };

  return <main className={styles.page}>
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldJsonHtml }} />
    <HashTab path={path} />
    <Link href="/posel" className={mpStyles.back}>← Posłowie</Link>
    <header className={mpStyles.head}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {mp.photoUrl && <img src={mp.photoUrl} alt="" width={128} height={160} />}
      <div>
        <h1>{mp.firstLastName}</h1>
        <p className={mpStyles.club}><ClubBadge klub={mp.clubRef ?? "niez."} size="md" variant="logo" />{clubName ?? mp.clubRef ?? "Poza klubami"}</p>
        <p>{[mp.districtNum && `Okręg ${mp.districtNum}${mp.voivodeship ? `, województwo ${mp.voivodeship}` : ""}`, mp.profession, mp.birthDate && `ur. ${fullDatePl(mp.birthDate)}`].filter(Boolean).join(" · ")}{!mp.active && <strong> Mandat wygasł.</strong>}</p>
        <p className={mpStyles.links}>
          {mp.email && <a href={`mailto:${mp.email}`}>{mp.email}</a>}
          {expSummary?.dataConfidence === "verified" && <Link href={`${path}?widok=wydatki`} scroll={false}>{PLN_INT.format(expSummary.totalSpent)} na biuro w {expSummary.year} r.</Link>}
        </p>
      </div>
    </header>
    <dl className={mpStyles.facts}>{facts.map(([value, label]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
    <DirectoryTabs label="Informacje o pośle" tabs={VIEWS.map(([id, label]) => ({ label, active: id === view, href: directoryHref(path, { widok: id }) }))} />
    <Suspense key={`${view}-${page}-${readText(query.glosy)}`} fallback={<p className={styles.empty}>Wczytuję…</p>}>{panels[view]}</Suspense>
  </main>;
}
