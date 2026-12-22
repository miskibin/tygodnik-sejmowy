import type { Metadata } from "next";
import Link from "next/link";
import { ClubBadge } from "@/components/clubs/ClubBadge";
import { DirectoryPage, DirectorySearch, Pager, directoryHref, directoryStyles as styles, readPage, readText } from "@/components/directory/Directory";
import { UrlSelect } from "@/components/directory/UrlSelect";
import { KLUB_LABELS } from "@/lib/atlas/constants";
import { getDistrictByPostcode, getDistricts, readPostcode } from "@/lib/db/district";
import { getAllMpCardStats } from "@/lib/db/mp-card-stats";
import { getAllActiveMps } from "@/lib/db/mps";
import { pluralPl } from "@/lib/format/relative-pl";
import { SavedDistrict } from "./_components/SavedDistrict";
import mpStyles from "./posel.module.css";

export const metadata: Metadata = {
  title: "Posłowie",
  description: "Znajdź posłów ze swojego okręgu i sprawdź, jak głosują, jak często są na głosowaniach i o co pytają.",
  alternates: { canonical: "/posel" },
};

const PAGE_SIZE = 40;
const SORTS = [
  ["", "Alfabetycznie"], ["obecnosc", "Najwięcej opuszczonych głosowań"], ["wbrew", "Najczęściej inaczej niż klub"],
  ["wystapienia", "Najwięcej wystąpień"], ["interpelacje", "Najwięcej interpelacji"],
] as const;

const fold = (text: string) => text.toLocaleLowerCase("pl").normalize("NFD").replace(/\p{M}/gu, "").replaceAll("ł", "l");
const lastName = (name: string) => name.split(/\s+/).at(-1) ?? name;
const percent = (value: number) => `${Math.round(value)}%`;

export default async function MpsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const q = readText(params.q);
  const postcode = readPostcode(q);
  const [mps, stats, districts, found] = await Promise.all([
    getAllActiveMps(), getAllMpCardStats(), getDistricts(), postcode ? getDistrictByPostcode(postcode) : null,
  ]);
  const club = readText(params.klub);
  const sort = SORTS.find(([id]) => id === readText(params.kolejnosc))?.[0] ?? "";
  const district = found ?? districts.find(d => d.num === Number(readText(params.okreg))) ?? null;
  const clubs = [...new Set(mps.map(m => m.clubRef ?? "niez."))]
    .map(id => ({ id, count: mps.filter(m => (m.clubRef ?? "niez.") === id).length })).sort((a, b) => b.count - a.count);
  const text = postcode ? "" : q;
  const words = fold(text).split(/\s+/).filter(Boolean);

  const matching = postcode && !found ? [] : mps.filter(m =>
    (!club || (m.clubRef ?? "niez.") === club) && (!district || m.districtNum === district.num)
    && words.every(word => fold(m.firstLastName).includes(word)));
  const of = (id: number) => stats.get(id);
  const compare: Record<string, (a: number, b: number) => number> = {
    obecnosc: (a, b) => (of(a)?.attendancePct ?? 101) - (of(b)?.attendancePct ?? 101),
    wbrew: (a, b) => (of(a)?.loyaltyPct ?? 101) - (of(b)?.loyaltyPct ?? 101),
    wystapienia: (a, b) => (of(b)?.statementCount ?? 0) - (of(a)?.statementCount ?? 0),
    interpelacje: (a, b) => (of(b)?.questionCount ?? 0) - (of(a)?.questionCount ?? 0),
  };
  matching.sort((a, b) => (compare[sort]?.(a.mpId, b.mpId) || 0)
    || lastName(a.firstLastName).localeCompare(lastName(b.firstLastName), "pl") || a.firstLastName.localeCompare(b.firstLastName, "pl"));

  const pages = Math.max(1, Math.ceil(matching.length / PAGE_SIZE));
  const page = Math.min(readPage(params.strona), pages);
  const keep = { q: text, klub: club, okreg: district?.num, kolejnosc: sort };
  const href = (change: Record<string, string | number | null | undefined>) => directoryHref("/posel", { ...keep, ...change });
  const filtered = Boolean(q || club || district);

  return <DirectoryPage title="Posłowie">
    <DirectorySearch path="/posel" query={q} label="Nazwisko posła albo kod pocztowy" placeholder="Nazwisko albo Twój kod pocztowy, np. 50-001"
      keep={{ klub: club, kolejnosc: sort }} />
    <div className={styles.filters}><div className={styles.selects}>
      <UrlSelect label="Klub" value={href({ klub: club })} options={[{ href: href({ klub: "" }), label: "Wszystkie kluby" },
        ...clubs.map(c => ({ href: href({ klub: c.id }), label: `${KLUB_LABELS[c.id] ?? c.id} (${c.count})` }))]} />
      <UrlSelect label="Okręg wyborczy" value={href({})} options={[{ href: href({ okreg: "" }), label: "Cała Polska" },
        ...districts.map(d => ({ href: href({ okreg: d.num }), label: `${d.name} (okręg ${d.num})` }))]} />
      <UrlSelect label="Kolejność" value={href({})} options={SORTS.map(([id, label]) => ({ href: href({ kolejnosc: id }), label }))} />
      {!district && <SavedDistrict />}
    </div></div>
    <p className={styles.count}>
      {district && postcode ? `Kod ${postcode} należy do okręgu ${district.num} (${district.name}). ` : ""}
      {matching.length} {pluralPl(matching.length, ["poseł", "posłów", "posłów"])}
      {filtered && <> · <Link href="/posel">Pokaż wszystkich</Link></>}
    </p>
    {matching.length === 0 ? <p className={styles.empty}>{postcode && !found
      ? <>Nie mamy kodu {postcode} w bazie. Wybierz okręg z listy powyżej.</>
      : <>Nie ma posła pasującego do wybranych kryteriów. Lista obejmuje osoby, które obecnie sprawują mandat.</>}</p>
      : <ul className={mpStyles.people}>{matching.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE).map(m => {
        const s = of(m.mpId);
        const facts = [
          s?.attendancePct != null && `obecność na głosowaniach ${percent(s.attendancePct)}`,
          sort === "wbrew" && s?.loyaltyPct != null && `z klubem ${s.loyaltyPct.toLocaleString("pl-PL")}%`,
          sort === "wystapienia" && `${s?.statementCount ?? 0} ${pluralPl(s?.statementCount ?? 0, ["wystąpienie", "wystąpienia", "wystąpień"])}`,
          sort === "interpelacje" && `${s?.questionCount ?? 0} ${pluralPl(s?.questionCount ?? 0, ["interpelacja", "interpelacje", "interpelacji"])}`,
        ].filter(Boolean);
        return <li key={m.mpId}><Link href={`/posel/${m.mpId}`}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {m.photoUrl ? <img src={m.photoUrl} alt="" loading="lazy" width={48} height={60} /> : <span className={mpStyles.noPhoto} aria-hidden />}
          <span>
            <strong>{m.firstLastName}</strong>
            <span className={mpStyles.club}><ClubBadge klub={m.clubRef ?? "niez."} size="sm" variant="logo" />{KLUB_LABELS[m.clubRef ?? "niez."] ?? m.clubRef}
              {!district && m.districtNum != null && ` · ${districts.find(d => d.num === m.districtNum)?.name ?? `okręg ${m.districtNum}`}`}</span>
            {facts.length > 0 && <span>{facts.join(", ")}</span>}
          </span>
        </Link></li>;
      })}</ul>}
    <Pager page={page} pages={pages} href={n => href({ strona: n })} />
  </DirectoryPage>;
}
