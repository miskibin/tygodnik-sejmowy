import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { ClubBadge } from "@/components/clubs/ClubBadge";
import { DirectoryTabs, Pager, StatusText, directoryHref, directoryStyles as styles, readPage, readText } from "@/components/directory/Directory";
import { getCommittee, getCommitteeLinkedPrints, getCommitteeMembers, getCommitteeSittings, getSubcommittees, parseAgendaHtml, type CommitteeMember, type CommitteeSitting } from "@/lib/db/committees";
import { fullDatePl, todayWarsaw } from "@/lib/format/dates-pl";
import mpStyles from "../../posel/posel.module.css";

type Props = { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };
const load = cache(async (raw: string) => {
  const id = Number(raw);
  return Number.isSafeInteger(id) && id > 0 ? getCommittee(id) : null;
});

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const committee = await load((await params).id);
  return committee ? {
    title: committee.name,
    description: committee.scope?.slice(0, 200) ?? `${committee.name}: posiedzenia, projekty i skład.`,
    alternates: { canonical: `/komisja/${committee.id}` },
  } : {};
}

const PAGE = 15;

function Sitting({ sitting, planned }: { sitting: CommitteeSitting; planned?: boolean }) {
  const agenda = parseAgendaHtml(sitting.agendaHtml);
  const time = sitting.startAt?.match(/T(\d{2}:\d{2})/)?.[1];
  return <li className={styles.row}>
    <p className={styles.rowMeta}>
      {sitting.date && <time dateTime={sitting.date}>{fullDatePl(sitting.date)}{time && time !== "00:00" && `, ${time}`}</time>}
      {planned && sitting.room && <span>{sitting.room}</span>}
      {sitting.closed && <span>posiedzenie zamknięte</span>}
    </p>
    {agenda.length === 0 ? <h3>Porządek obrad nie został podany</h3> : <h3>{agenda[0].text}</h3>}
    {agenda.length > 1 && <details className={styles.more}><summary>Pozostałe punkty ({agenda.length - 1})</summary>
      <ul>{agenda.slice(1).map((item, index) => <li key={index}>{item.text}</li>)}</ul></details>}
    {sitting.videoPlayerLink && <p className={mpStyles.links}><a href={sitting.videoPlayerLink} target="_blank" rel="noopener noreferrer">Obejrzyj nagranie</a></p>}
  </li>;
}

function Members({ members }: { members: CommitteeMember[] }) {
  return <ul className={mpStyles.people}>{members.map(member => <li key={member.mpId}><Link href={`/posel/${member.mpId}`}>
    {/* eslint-disable-next-line @next/next/no-img-element */}
    {member.photoUrl ? <img src={member.photoUrl} alt="" width={48} height={60} loading="lazy" /> : <span className={mpStyles.noPhoto} />}
    <span><strong>{member.firstLastName}</strong>{member.function && <span>{member.function}</span>}
      <span className={mpStyles.club}><ClubBadge klub={member.clubShort} variant="logo" />{member.clubShort}</span></span>
  </Link></li>)}</ul>;
}

const VIEWS = [["", "Posiedzenia"], ["projekty", "Projekty"], ["sklad", "Skład"]] as const;

export default async function CommitteePage({ params, searchParams }: Props) {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const committee = await load(id);
  if (!committee) notFound();
  const view = VIEWS.find(([key]) => key === readText(query.widok))?.[0] ?? "";
  const path = `/komisja/${committee.id}`;
  const [members, sittings, prints, subcommittees] = await Promise.all([
    getCommitteeMembers(committee.id), view === "" ? getCommitteeSittings(committee.id) : [],
    view === "projekty" ? getCommitteeLinkedPrints(committee.id, 40) : [], view === "sklad" ? getSubcommittees(committee.id) : [],
  ]);
  const today = todayWarsaw();
  // Past sittings still marked as planned were never confirmed by the Sejm API.
  const upcoming = sittings.filter(s => s.status !== "FINISHED" && s.date && s.date.slice(0, 10) >= today).reverse();
  const held = sittings.filter(s => s.status !== "PLANNED" && !upcoming.includes(s));
  const pages = Math.max(1, Math.ceil(held.length / PAGE));
  const page = Math.min(readPage(query.strona), pages);
  const named = subcommittees.filter(sub => sub.name && sub.name !== sub.code);

  return <main className={styles.page}>
    <Link className={mpStyles.back} href="/komisja">← Komisje sejmowe</Link>
    <h1>{committee.name}</h1>
    {committee.scope && <p className={styles.intro}>{committee.scope}</p>}
    <div className={styles.filters}><DirectoryTabs label="Informacje o komisji" tabs={VIEWS.map(([key, label]) => ({
      label, href: directoryHref(path, { widok: key }), active: key === view, count: key === "sklad" ? members.length : undefined,
    }))} /></div>

    {view === "" && <>
      {upcoming.length > 0 && page === 1 && <section className={styles.group}>
        <header><h2>Zaplanowane posiedzenia</h2></header>
        <ul className={styles.list}>{upcoming.map(s => <Sitting key={s.id} sitting={s} planned />)}</ul>
      </section>}
      {held.length === 0 ? <p className={styles.empty}>Nie odnotowano jeszcze posiedzeń tej komisji.</p> : <section className={styles.group}>
        <header><h2>Odbyte posiedzenia</h2><span>{held.length}</span></header>
        <ul className={styles.list}>{held.slice((page - 1) * PAGE, page * PAGE).map(s => <Sitting key={s.id} sitting={s} />)}</ul>
      </section>}
      <Pager page={page} pages={pages} href={n => directoryHref(path, { strona: n })} />
    </>}

    {view === "projekty" && (prints.length === 0 ? <p className={styles.empty}>Nie ma projektów powiązanych z tą komisją.</p>
      : <ul className={styles.list}>{prints.map(print => <li key={print.printId} className={styles.row}>
        <p className={styles.rowMeta}>{print.status && <StatusText tone={print.tone}>{print.status}</StatusText>}{print.lastTouched && <span>w komisji: {fullDatePl(print.lastTouched)}</span>}</p>
        <h2><Link href={`/proces/${print.term}/${encodeURIComponent(print.number)}`}>{print.shortTitle ?? print.title}</Link></h2>
      </li>)}</ul>)}

    {view === "sklad" && <>
      {members.length === 0 ? <p className={styles.empty}>Sejm nie podał jeszcze składu tej komisji.</p> : <Members members={members} />}
      {named.length > 0 && <section className={styles.group}>
        <header><h2>Podkomisje</h2></header>
        <ul className={styles.list}>{named.map(sub => <li key={sub.id} className={styles.row}><h3><Link href={`/komisja/${sub.id}`}>{sub.name}</Link></h3></li>)}</ul>
      </section>}
      {committee.compositionDate && <p className={styles.count}>Skład z {fullDatePl(committee.compositionDate)}.</p>}
    </>}
  </main>;
}
