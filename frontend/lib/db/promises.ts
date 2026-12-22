import "server-only";

import { unstable_cache } from "next/cache";
import { supabase } from "@/lib/supabase";
import type { ProcessPhase } from "@/lib/db/process-directory";

const TERM = 10;

/** A bill the matcher tied to a promise, with what has happened to it. */
export type PromiseBill = {
  number: string; title: string; phase: ProcessPhase | null; status: string | null;
  date: string | null; rationale: string | null; confirmed: boolean;
};
export type PromiseState = "enacted" | "progress" | "stopped" | "none";
export type CampaignPromise = {
  id: number; party: string; slug: string; title: string; quote: string | null; sourceUrl: string | null; year: number | null;
  bills: PromiseBill[]; state: PromiseState;
};

/** Describes the bills, not whether the promise was kept: that needs a human reading. */
function stateOf(bills: PromiseBill[]): PromiseState {
  if (bills.length === 0) return "none";
  if (bills.some(b => b.phase === "done")) return "enacted";
  if (bills.some(b => b.phase !== "closed" && b.status !== "Weto prezydenta")) return "progress";
  return "stopped";
}

type Candidate = { promise_id: number; print_number: string; match_status: "confirmed" | "candidate"; match_rationale: string | null; similarity: number | null };

async function describeBills(rows: Candidate[]): Promise<Map<number, PromiseBill[]>> {
  const out = new Map<number, PromiseBill[]>();
  if (rows.length === 0) return out;
  const sb = supabase();
  const numbers = [...new Set(rows.map(r => r.print_number))];
  const prints: { number: string; short_title: string | null; title: string; parent_number: string | null }[] = [];
  const stages: { print_number: string; processes: { number: string } | null }[] = [];
  // Committee reports, opinions and Senate resolutions belong to another print's process.
  for (let i = 0; i < numbers.length; i += 100) {
    const batch = numbers.slice(i, i + 100);
    const [a, b] = await Promise.all([
      sb.from("prints").select("number,short_title,title,parent_number").eq("term", TERM).in("number", batch),
      sb.from("process_stages").select("print_number,processes!inner(number,term)").eq("processes.term", TERM).in("print_number", batch),
    ]);
    if (a.error) throw a.error;
    if (b.error) throw b.error;
    prints.push(...(a.data ?? []) as typeof prints);
    stages.push(...(b.data ?? []) as unknown as typeof stages);
  }
  const owner = new Map([...prints.flatMap(p => p.parent_number ? [[p.number, p.parent_number] as const] : []), ...stages.flatMap(s => s.processes ? [[s.print_number, s.processes.number] as const] : [])]);
  const wanted = [...new Set([...numbers, ...owner.values()])];
  const status = new Map<string, { number: string; phase: ProcessPhase; status_label: string; last_date: string | null; headline: string }>();
  for (let i = 0; i < wanted.length; i += 100) {
    const { data, error } = await sb.from("process_status_v").select("number,phase,status_label,last_date,headline").eq("term", TERM).in("number", wanted.slice(i, i + 100));
    if (error) throw error;
    for (const row of data ?? []) status.set(row.number, row as never);
  }
  const title = new Map(prints.map(p => [p.number, p.short_title || p.title]));
  for (const row of [...rows].sort((a, b) => Number(b.match_status === "confirmed") - Number(a.match_status === "confirmed") || Number(b.similarity) - Number(a.similarity))) {
    const number = status.has(row.print_number) ? row.print_number : owner.get(row.print_number) ?? row.print_number;
    const list = out.get(row.promise_id) ?? [];
    if (list.some(b => b.number === number)) continue;
    const s = status.get(number);
    list.push({ number, title: s?.headline ?? title.get(row.print_number) ?? `Druk ${number}`, phase: s?.phase ?? null, status: s?.status_label ?? null,
      date: s?.last_date ?? null, rationale: row.match_rationale, confirmed: row.match_status === "confirmed" });
    out.set(row.promise_id, list);
  }
  return out;
}

const PROMISE_COLUMNS = "id,party_code,slug,title,source_quote,source_url,source_year";
type PromiseSource = { id: number; party_code: string | null; slug: string | null; title: string; source_quote: string | null; source_url: string | null; source_year: number | null };
const CANDIDATE_COLUMNS = "promise_id,print_number,match_status,match_rationale,similarity";

function assemble(p: PromiseSource, bills: PromiseBill[]): CampaignPromise {
  return { id: p.id, party: p.party_code ?? "", slug: p.slug ?? String(p.id), title: p.title, quote: p.source_quote, sourceUrl: p.source_url,
    year: p.source_year, bills, state: stateOf(bills.filter(b => b.confirmed)) };
}

export const getPromises = unstable_cache(async (): Promise<CampaignPromise[]> => {
  const sb = supabase();
  const [promises, matches] = await Promise.all([
    sb.from("promises").select(PROMISE_COLUMNS).order("title"),
    sb.from("promise_print_candidates").select(CANDIDATE_COLUMNS).eq("match_status", "confirmed").eq("print_term", TERM),
  ]);
  if (promises.error) throw promises.error;
  if (matches.error) throw matches.error;
  const bills = await describeBills((matches.data ?? []) as Candidate[]);
  return ((promises.data ?? []) as PromiseSource[]).map(p => assemble(p, bills.get(p.id) ?? []));
}, ["promises", "v3"], { revalidate: 300 });

export async function getPromise(party: string, slug: string): Promise<CampaignPromise | null> {
  const sb = supabase();
  const find = sb.from("promises").select(PROMISE_COLUMNS).eq("party_code", party);
  const { data, error } = await (/^\d+$/.test(slug) ? find.eq("id", Number(slug)) : find.eq("slug", slug)).maybeSingle();
  if (error) throw error;
  if (!data) return null;
  const matches = await sb.from("promise_print_candidates").select(CANDIDATE_COLUMNS)
    .eq("promise_id", data.id).eq("print_term", TERM).in("match_status", ["confirmed", "candidate"]);
  if (matches.error) throw matches.error;
  const bills = await describeBills((matches.data ?? []) as Candidate[]);
  return assemble(data as PromiseSource, bills.get(data.id) ?? []);
}
