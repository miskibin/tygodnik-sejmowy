import "server-only";

import { supabase } from "@/lib/supabase";
import { fullDatePl } from "@/lib/format/dates-pl";
import { readableTitle, voteMeaning, type StoryVote } from "@/lib/weekly-stories";
import type { FtsHit, FtsScope, FtsKind } from "./fts-types";

type Raw = { kind: FtsKind; entity_id: string; rank: number; headline: string };
type Found = Omit<FtsHit, "kind" | "id" | "headline"> & { headline?: string };
type Rows<T> = PromiseLike<{ data: unknown; error: unknown }> & { __row?: T };

async function rowsOf<T>(request: Rows<T>): Promise<T[]> {
  const { data, error } = await request;
  if (error) throw error;
  return (data ?? []) as T[];
}

const joined = (parts: (string | number | null | undefined | false)[]) => parts.filter(Boolean).join(" · ") || null;

/** entity_id is "term:number" for prints and the row id for everything else. */
const LOADERS: Record<FtsKind, (ids: string[]) => Promise<Map<string, Found>>> = {
  async print(ids) {
    const sb = supabase();
    const numbers = ids.filter(id => id.startsWith("10:")).map(id => id.slice(3));
    const [prints, statuses] = await Promise.all([
      rowsOf<{ number: string; short_title: string | null; title: string }>(
        sb.from("prints").select("number, short_title, title").eq("term", 10).in("number", numbers)),
      rowsOf<{ number: string; status_label: string }>(
        sb.from("process_status_v").select("number, status_label").eq("term", 10).in("number", numbers)),
    ]);
    const status = new Map(statuses.map(row => [row.number, row.status_label]));
    return new Map(prints.map(p => [`10:${p.number}`, {
      label: p.short_title || p.title, href: `/proces/10/${encodeURIComponent(p.number)}`,
      meta: joined([status.get(p.number), `druk ${p.number}`]),
    }]));
  },
  async voting(ids) {
    const rows = await rowsOf<StoryVote & { print_title: string | null }>(supabase().from("voting_list_v")
      .select("id, voting_number, title, topic, description, short_title, print_title, date, yes, no, abstain, majority_votes, motion_polarity, kind")
      .in("id", ids));
    return new Map(rows.map(v => [String(v.id), {
      label: (v.kind !== "ON_LIST" && v.print_title) || v.short_title || readableTitle(v.title),
      headline: voteMeaning(v).question, href: `/glosowanie/${v.id}`, meta: joined([voteMeaning(v).label, fullDatePl(v.date)]),
    }]));
  },
  async mp(ids) {
    const rows = await rowsOf<{ id: number; mp_id: number; first_last_name: string; club_ref: string | null; district_num: number | null; active: boolean }>(
      supabase().from("mps").select("id, mp_id, first_last_name, club_ref, district_num, active").in("id", ids));
    return new Map(rows.map(m => [String(m.id), {
      label: m.first_last_name, headline: "", href: `/posel/${m.mp_id}`,
      meta: joined([m.club_ref, m.district_num && `okręg ${m.district_num}`, !m.active && "mandat wygasł"]),
    }]));
  },
  async committee(ids) {
    const rows = await rowsOf<{ id: number; name: string }>(supabase().from("committees").select("id, name").in("id", ids));
    return new Map(rows.map(c => [String(c.id), { label: c.name, headline: "", href: `/komisja/${c.id}`, meta: null }]));
  },
  async promise(ids) {
    const rows = await rowsOf<{ id: number; party_code: string | null; slug: string | null; title: string; source_year: number | null }>(
      supabase().from("promises").select("id, party_code, slug, title, source_year").in("id", ids));
    return new Map(rows.filter(p => p.party_code && p.slug).map(p => [String(p.id), {
      label: p.title, headline: "", href: `/obietnice/${encodeURIComponent(p.party_code!)}/${encodeURIComponent(p.slug!)}`,
      meta: joined([p.party_code, p.source_year]),
    }]));
  },
  async statement(ids) {
    const rows = await rowsOf<{ id: number; speaker_name: string | null; function: string | null; proceeding_day: { date: string } | null }>(
      supabase().from("proceeding_statements").select("id, speaker_name, function, proceeding_day:proceeding_days(date)").in("id", ids));
    return new Map(rows.map(s => [String(s.id), {
      label: s.speaker_name || "Wypowiedź", href: `/mowa/${s.id}`, meta: joined([s.function, fullDatePl(s.proceeding_day?.date)]),
    }]));
  },
};

export async function ftsSearch(query: string, scope: FtsScope = "all", limit = 20): Promise<FtsHit[]> {
  const trimmed = query.trim();
  if (!trimmed) return [];
  const raw = await rowsOf<Raw>(supabase().rpc("citizen_search", { p_query: trimmed, p_scope: scope, p_limit: limit }));
  const kinds = [...new Set(raw.map(row => row.kind))];
  const loaded = new Map(await Promise.all(kinds.map(async kind =>
    [kind, await LOADERS[kind](raw.filter(row => row.kind === kind).map(row => row.entity_id))] as const)));
  return raw.flatMap(row => {
    const found = loaded.get(row.kind)?.get(row.entity_id);
    return found ? [{ kind: row.kind, id: row.entity_id, ...found, headline: found.headline ?? row.headline ?? "" }] : [];
  });
}
