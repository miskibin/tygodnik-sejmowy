import "server-only";
import { supabase } from "@/lib/supabase";
import type { TopicId } from "@/lib/topics";

export type ProcessPhase = "sejm" | "senate" | "president" | "done" | "closed";
export type ProcessKind = "bill" | "resolution" | "other";
export type ProcessStatusRow = {
  id: number; term: number; number: string; kind: ProcessKind; phase: ProcessPhase;
  status_label: string; headline: string; title: string; lead: string | null;
  topic_tags: string[] | null; sponsor_authority: string | null;
  start_date: string | null; last_date: string | null; idle_days: number | null;
  stalled: boolean; display_address: string | null;
};
export type ProcessFilter = {
  query: string; kind: ProcessKind | null; phase: ProcessPhase | null;
  topic: TopicId | null; stalled: boolean; page: number;
};

export const PROCESS_PAGE_SIZE = 25;
const PHASES: ProcessPhase[] = ["sejm", "senate", "president", "done", "closed"];

/** Search understands Polish inflection, so it is resolved to numbers first. */
async function matchingNumbers(query: string): Promise<string[]> {
  if (/^\d+$/.test(query)) return [query];
  const { data, error } = await supabase().rpc("citizen_search", { p_query: query, p_scope: "print", p_limit: 200 });
  if (error) throw error;
  return ((data ?? []) as { entity_id: string }[])
    .filter(row => row.entity_id.startsWith("10:")).map(row => row.entity_id.slice(3));
}

export async function getProcessDirectory(filter: ProcessFilter, term = 10): Promise<{
  rows: ProcessStatusRow[]; total: number; counts: Record<ProcessPhase, number>;
}> {
  const numbers = filter.query ? await matchingNumbers(filter.query) : null;
  const counts = { sejm: 0, senate: 0, president: 0, done: 0, closed: 0 };
  if (numbers?.length === 0) return { rows: [], total: 0, counts };

  function select(columns: string, head: boolean) {
    let request = supabase().from("process_status_v").select(columns, { count: "exact", head }).eq("term", term);
    if (filter.kind) request = request.eq("kind", filter.kind);
    if (filter.topic) request = request.contains("topic_tags", [filter.topic]);
    if (filter.stalled) request = request.eq("stalled", true);
    if (numbers) request = request.in("number", numbers);
    return request;
  }
  let list = select("*", false);
  if (filter.phase) list = list.eq("phase", filter.phase);
  const from = (filter.page - 1) * PROCESS_PAGE_SIZE;
  const [result, ...phaseCounts] = await Promise.all([
    list.order("last_date", { ascending: filter.stalled, nullsFirst: false }).order("id", { ascending: false })
      .range(from, from + PROCESS_PAGE_SIZE - 1),
    ...PHASES.map(phase => select("id", true).eq("phase", phase)),
  ]);
  // Asking past the last page is an ordinary empty page, not a failure.
  if (result.error && result.error.code !== "PGRST103") throw result.error;
  phaseCounts.forEach((response, index) => {
    if (response.error) throw response.error;
    counts[PHASES[index]] = response.count ?? 0;
  });
  return {
    rows: (result.data ?? []) as unknown as ProcessStatusRow[],
    total: filter.phase ? counts[filter.phase] : Object.values(counts).reduce((a, b) => a + b, 0),
    counts,
  };
}

export async function getProcessStatus(term: number, number: string): Promise<ProcessStatusRow | null> {
  const { data, error } = await supabase().from("process_status_v").select("*").eq("term", term).eq("number", number).maybeSingle();
  if (error) throw error;
  return data as ProcessStatusRow | null;
}
