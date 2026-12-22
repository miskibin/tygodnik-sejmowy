import "server-only";

import { unstable_cache } from "next/cache";
import { supabase } from "@/lib/supabase";

import { topicsFromDb, type EventType, type NextSittingInfo, type SittingInfo, type WeeklyEvent } from "@/lib/events-types";

// Re-export for callers that hit this module — keeps import paths stable
// while pure types live in lib/events-types.ts (so client components can
// pull types without dragging in the server-only data layer).
export type { NextSittingInfo, SittingInfo, WeeklyEvent, EventType };

// Batches PostgREST work; keeps prerender + ISR under budget and cuts warm latency.
const EVENTS_REVALIDATE_SEC = 300;

async function loadSittingsIndex(term: number): Promise<SittingInfo[]> {
  const sb = supabase();
  const { data, error } = await sb
    .from("tygodnik_sittings")
    .select("term, sitting_num, sitting_title, first_date, last_date, print_count, event_count, top_topics")
    .eq("term", term)
    .order("sitting_num", { ascending: false });
  if (error) throw error;
  return (data ?? []).map((r): SittingInfo => ({
    term: r.term as number,
    sittingNum: r.sitting_num as number,
    title: (r.sitting_title as string) ?? "",
    firstDate: (r.first_date as string) ?? "",
    lastDate: (r.last_date as string) ?? "",
    printCount: (r.print_count as number) ?? 0,
    eventCount: (r.event_count as number) ?? 0,
    topTopics: topicsFromDb(r.top_topics as string[] | null),
  }));
}

export function getSittingsIndex(term = 10): Promise<SittingInfo[]> {
  return unstable_cache(
    async () => loadSittingsIndex(term),
    ["tygodnik-sittings-index", String(term)],
    { revalidate: EVENTS_REVALIDATE_SEC },
  )();
}

type TygodnikSittingRow = {
  term: number;
  sitting_num: number;
  sitting_title: string | null;
  first_date: string | null;
  last_date: string | null;
  print_count: number | null;
  event_count: number | null;
  top_topics: string[] | null;
};

function mapTygodnikSittingRow(row: TygodnikSittingRow): SittingInfo {
  return {
    term: row.term,
    sittingNum: row.sitting_num,
    title: row.sitting_title ?? "",
    firstDate: row.first_date ?? "",
    lastDate: row.last_date ?? "",
    printCount: row.print_count ?? 0,
    eventCount: row.event_count ?? 0,
    topTopics: topicsFromDb(row.top_topics),
  };
}

async function loadLatestSittingWithEvents(term: number): Promise<SittingInfo | null> {
  const sb = supabase();
  const today = warsawToday();
  const cols =
    "term, sitting_num, sitting_title, first_date, last_date, print_count, event_count, top_topics";

  // Include the current sitting once it has started; its edition labels
  // ongoing proceedings. Exclude future agendas even if drafts exist.
  const startedRes = await sb
    .from("tygodnik_sittings")
    .select(cols)
    .eq("term", term)
    .gt("event_count", 0)
    .lte("first_date", today)
    .order("sitting_num", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (startedRes.error) throw startedRes.error;
  if (startedRes.data) return mapTygodnikSittingRow(startedRes.data as TygodnikSittingRow);

  // Fallback for the very start of a term when no sitting has started
  // yet — better to show the upcoming sitting than nothing at all.
  const fallbackRes = await sb
    .from("tygodnik_sittings")
    .select(cols)
    .eq("term", term)
    .gt("event_count", 0)
    .order("sitting_num", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (fallbackRes.error) throw fallbackRes.error;
  if (!fallbackRes.data) return null;
  return mapTygodnikSittingRow(fallbackRes.data as TygodnikSittingRow);
}

export function getLatestSittingWithEvents(term = 10): Promise<SittingInfo | null> {
  return unstable_cache(
    async () => loadLatestSittingWithEvents(term),
    ["tygodnik-latest-sitting", String(term)],
    { revalidate: EVENTS_REVALIDATE_SEC },
  )();
}

function warsawToday(): string {
  // sv-SE locale formats as YYYY-MM-DD; timeZone pins to Warsaw so the
  // "is sitting active today?" check doesn't drift on UTC-running servers.
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Warsaw" }).format(new Date());
}

async function loadNextOrCurrentSitting(term: number): Promise<NextSittingInfo | null> {
  const today = warsawToday();
  const sb = supabase();
  const { data, error } = await sb
    .from("tygodnik_sittings")
    .select("term, sitting_num, first_date, last_date")
    .eq("term", term)
    .gte("last_date", today)
    .order("first_date", { ascending: true })
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  const firstDate = (data.first_date as string) ?? "";
  const lastDate = (data.last_date as string) ?? "";
  return {
    term: data.term as number,
    sittingNum: data.sitting_num as number,
    firstDate,
    lastDate,
    isActive: today >= firstDate && today <= lastDate,
  };
}

export function getNextOrCurrentSitting(term = 10): Promise<NextSittingInfo | null> {
  return unstable_cache(
    async () => loadNextOrCurrentSitting(term),
    ["tygodnik-next-sitting", String(term)],
    // 5-minute cache: posiedzenie schedule doesn't churn intra-day, but
    // we want the "trwają" flag to flip soon after first/last date crosses.
    { revalidate: EVENTS_REVALIDATE_SEC },
  )();
}
