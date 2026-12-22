import "server-only";
import { supabase } from "@/lib/supabase";
import { caseOutcome, readableTitle, type CaseOutcome, type StoryVote } from "@/lib/weekly-stories";

type Row = StoryVote & { sitting: number; print_number: string | null; print_title: string | null };
export type VotingCase = {
  key: string; title: string; date: string; sitting: number; printNumber: string | null;
  outcome: CaseOutcome; votes: StoryVote[];
};

const COLUMNS = "id,sitting,voting_number,date,title,topic,description,short_title,yes,no,abstain,majority_votes,motion_polarity,kind,options,print_number,print_title";

function toCase(key: string, rows: Row[]): VotingCase {
  const votes = [...rows].sort((a, b) => a.voting_number - b.voting_number);
  const outcome = caseOutcome(votes)!;
  const named = votes.find(v => v.print_title);
  const last = votes[votes.length - 1];
  return {
    key, sitting: last.sitting, date: (outcome.vote ?? last).date, votes, outcome,
    title: (last.kind === "ON_LIST" ? null : named?.print_title) || outcome.vote?.short_title || readableTitle(last.title),
    printNumber: named?.print_number ?? last.print_number,
  };
}

/** Votes on one agenda item form one case; the newest case comes first. */
export async function getSittingVotingCases(sitting: number, term = 10): Promise<VotingCase[]> {
  const { data, error } = await supabase().from("voting_list_v").select(COLUMNS)
    .eq("term", term).eq("sitting", sitting).order("voting_number", { ascending: false }).limit(1000);
  if (error) throw error;
  const groups = new Map<string, Row[]>();
  for (const row of (data ?? []) as unknown as Row[]) {
    const item = /^Pkt\.\s*(\d+)/i.exec(row.title)?.[1];
    const key = item ? `pkt-${item}` : row.print_number ? `druk-${row.print_number}` : `glos-${row.id}`;
    groups.set(key, [...(groups.get(key) ?? []), row]);
  }
  return [...groups].map(([key, rows]) => toCase(key, rows)).sort((a, b) => b.date.localeCompare(a.date));
}

export async function searchVotingCases(query: string, term = 10): Promise<VotingCase[]> {
  const sb = supabase();
  const { data: hits, error: searchError } = await sb.rpc("citizen_search", { p_query: query, p_scope: "voting", p_limit: 60 });
  if (searchError) throw searchError;
  const ids = ((hits ?? []) as { entity_id: string }[]).map(hit => Number(hit.entity_id));
  if (!ids.length) return [];
  const { data, error } = await sb.from("voting_list_v").select(COLUMNS).eq("term", term).in("id", ids).order("date", { ascending: false });
  if (error) throw error;
  return ((data ?? []) as unknown as Row[]).map(row => toCase(`glos-${row.id}`, [row]));
}
