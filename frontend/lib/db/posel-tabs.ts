import "server-only";

import { cleanStatementBody } from "@/lib/speechExcerpt";
import { supabase } from "@/lib/supabase";
import type { StoryVote } from "@/lib/weekly-stories";
import {
  computePromiseAlignment,
  type MotionPolarity,
  type PromiseAlignment,
  type PromiseStance,
} from "@/lib/promiseAlignment";

const DEFAULT_TERM = 10;

const STATS_FETCH_PAGE = 1000;

export { MP_QUESTIONS_STATEMENTS_TAB_LIMIT } from "@/lib/posel-tab-page-size";

export type VoteValue = "YES" | "NO" | "ABSTAIN" | "ABSENT" | "PRESENT";

export type MpVoteTotals = { yes: number; no: number; abstain: number; absent: number; total: number; dissent: number };
/** One vote of one MP; `club_line` is what most of their club at that time chose. */
export type MpVoteRow = StoryVote & { print_number: string | null; print_title: string | null; vote: string; club_line: string | null };

export const MP_VOTES_PAGE = 30;

export async function getMpVotes(mpId: number, { dissent = false, page = 1 } = {}, term = DEFAULT_TERM): Promise<{ totals: MpVoteTotals; rows: MpVoteRow[] }> {
  const sb = supabase();
  const [totals, rows] = await Promise.all([
    sb.rpc("mp_vote_totals", { p_term: term, p_mp_id: mpId }).single(),
    sb.rpc("mp_vote_rows", { p_term: term, p_mp_id: mpId, p_dissent: dissent, p_limit: MP_VOTES_PAGE, p_offset: (page - 1) * MP_VOTES_PAGE }),
  ]);
  if (totals.error) throw totals.error;
  if (rows.error) throw rows.error;
  return { totals: totals.data as MpVoteTotals, rows: (rows.data ?? []) as MpVoteRow[] };
}

export type MpQuestionRow = {
  questionId: number;
  kind: string;
  num: number;
  title: string;
  sentDate: string | null;
  answerDelayedDays: number | null;
  recipients: string[];
};

/** Aggregates over all interpellations / written questions for an MP (full DB scan). */
export type MpQuestionsStats = {
  total: number;
  delayedCount: number;
  avgDelayDays: number | null;
  recipientsTop: Array<{ name: string; count: number }>;
};

type QRowFull = {
  question_id: number;
  questions: {
    id: number;
    kind: string;
    num: number;
    title: string | null;
    sent_date: string | null;
    answer_delayed_days: number | null;
    recipient_titles: string[] | null;
  };
};

type QAggRow = {
  question_id: number;
  questions: {
    answer_delayed_days: number | null;
    recipient_titles: string[] | null;
  };
};

function mapQRowFull(r: QRowFull): MpQuestionRow {
  return {
    questionId: r.question_id,
    kind: r.questions.kind,
    num: r.questions.num,
    title: r.questions.title ?? `${r.questions.kind} ${r.questions.num}`,
    sentDate: r.questions.sent_date,
    answerDelayedDays: r.questions.answer_delayed_days,
    recipients: r.questions.recipient_titles ?? [],
  };
}

export async function getMpQuestionsStats(mpId: number, term = DEFAULT_TERM): Promise<MpQuestionsStats> {
  const sb = supabase();
  const { count: totalN, error: cErr } = await sb
    .from("question_authors")
    .select("*", { count: "exact", head: true })
    .eq("term", term)
    .eq("mp_id", mpId);
  if (cErr) throw cErr;
  const total = totalN ?? 0;
  if (total === 0) {
    return { total: 0, delayedCount: 0, avgDelayDays: null, recipientsTop: [] };
  }

  const all: QAggRow[] = [];
  for (let offset = 0; ; offset += STATS_FETCH_PAGE) {
    const { data, error } = await sb
      .from("question_authors")
      .select("question_id, questions:questions!inner(answer_delayed_days, recipient_titles)")
      .eq("term", term)
      .eq("mp_id", mpId)
      .order("question_id", { ascending: true })
      .range(offset, offset + STATS_FETCH_PAGE - 1);
    if (error) throw error;
    const chunk = (data ?? []) as unknown as QAggRow[];
    all.push(...chunk);
    if (chunk.length < STATS_FETCH_PAGE) break;
  }

  let delayedCount = 0;
  let delaySum = 0;
  let delayN = 0;
  const recipientCount = new Map<string, number>();
  for (const r of all) {
    for (const name of r.questions.recipient_titles ?? []) {
      recipientCount.set(name, (recipientCount.get(name) ?? 0) + 1);
    }
    const d = r.questions.answer_delayed_days;
    if (d != null && d > 0) {
      delayedCount++;
      delaySum += d;
      delayN++;
    }
  }
  const recipientsTop = Array.from(recipientCount.entries())
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 10);

  return {
    total,
    delayedCount,
    avgDelayDays: delayN > 0 ? delaySum / delayN : null,
    recipientsTop,
  };
}

export async function getMpQuestionsRows(
  mpId: number,
  term = DEFAULT_TERM,
  offset: number,
  limit: number,
): Promise<MpQuestionRow[]> {
  if (limit <= 0) return [];
  const sb = supabase();
  const { data, error } = await sb
    .from("question_authors")
    .select(
      "question_id, questions:questions!inner(id, kind, num, title, sent_date, answer_delayed_days, recipient_titles)"
    )
    .eq("term", term)
    .eq("mp_id", mpId)
    .order("question_id", { ascending: false })
    .range(offset, offset + limit - 1);
  if (error) throw error;
  // Keep one stable global order across paginated API calls.
  // Re-sorting each page in memory can break cross-page ordering.
  return ((data ?? []) as unknown as QRowFull[]).map(mapQRowFull);
}

export type MpStatementRow = {
  id: number;
  date: string | null;
  function: string | null;
  rapporteur: boolean;
  secretary: boolean;
  bodyLength: number;
  excerpt: string;
  proceedingNumber: number | null;
  proceedingDay: string | null;
};

type StmtRowFull = {
  id: number;
  start_datetime: string | null;
  body_text: string | null;
  summary_one_line: string | null;
  function: string | null;
  rapporteur: boolean | null;
  secretary: boolean | null;
  proceeding_day_id: number | null;
};

export async function getMpStatementsRows(
  mpId: number,
  term = DEFAULT_TERM,
  offset: number,
  limit: number,
): Promise<MpStatementRow[]> {
  if (limit <= 0) return [];
  const sb = supabase();
  const { data, error } = await sb
    .from("proceeding_statements")
    .select("id, start_datetime, body_text, summary_one_line, function, rapporteur, secretary, proceeding_day_id")
    .eq("term", term)
    .eq("mp_id", mpId)
    .order("start_datetime", { ascending: false, nullsFirst: false })
    .range(offset, offset + limit - 1);
  if (error) throw error;
  const stmts = (data ?? []) as StmtRowFull[];

  const dayIds = Array.from(new Set(stmts.map((s) => s.proceeding_day_id).filter((x): x is number => x != null)));
  const dayInfo = new Map<number, { date: string | null; proceedingNumber: number | null }>();
  if (dayIds.length) {
    const dRes = await sb
      .from("proceeding_days")
      .select("id, date, proceeding_id")
      .in("id", dayIds)
      .limit(dayIds.length);
    if (dRes.error) throw dRes.error;
    type D = { id: number; date: string | null; proceeding_id: number | null };
    const days = (dRes.data ?? []) as D[];
    const procIds = Array.from(new Set(days.map((d) => d.proceeding_id).filter((x): x is number => x != null)));
    const procNumByPid = new Map<number, number>();
    if (procIds.length) {
      const pRes = await sb.from("proceedings").select("id, number").in("id", procIds).limit(procIds.length);
      if (pRes.error) throw pRes.error;
      for (const p of (pRes.data ?? []) as Array<{ id: number; number: number }>) procNumByPid.set(p.id, p.number);
    }
    for (const d of days) {
      dayInfo.set(d.id, {
        date: d.date,
        proceedingNumber: d.proceeding_id != null ? procNumByPid.get(d.proceeding_id) ?? null : null,
      });
    }
  }

  return stmts.map((s) => {
    const di = s.proceeding_day_id != null ? dayInfo.get(s.proceeding_day_id) : null;
    const body = s.body_text ?? "";
    const summ = s.summary_one_line?.trim();
    const cleaned = summ ? summ : cleanStatementBody(body);
    const excerpt = cleaned.length > 320 ? cleaned.slice(0, 320).trimEnd() + "…" : cleaned;
    return {
      id: s.id,
      date: s.start_datetime ?? di?.date ?? null,
      function: s.function,
      rapporteur: !!s.rapporteur,
      secretary: !!s.secretary,
      bodyLength: body.length,
      excerpt,
      proceedingNumber: di?.proceedingNumber ?? null,
      proceedingDay: di?.date ?? null,
    };
  });
}

export type PromiseAlignmentVote = {
  votingId: number;
  date: string | null;
  title: string;
  printTerm: number;
  printNumber: string;
  printShort: string | null;
  vote: VoteValue | "NONE";
  // Polarity-aware verdict; "absent" is distinct from "neutral" because the
  // dot UI uses different glyphs. NONE-vote rows return alignment=undefined.
  alignment?: PromiseAlignment;
};

export type PromiseAlignmentRow = {
  promiseId: number;
  promiseTitle: string;
  votes: PromiseAlignmentVote[];
};

export type MpPromiseAlignments = {
  partyCode: string | null;
  rows: PromiseAlignmentRow[];
  totalPromises: number;
  alignedCount: number;
  againstCount: number;
};

const CLUB_TO_PARTY_CODE: Record<string, string> = {
  KO: "KO",
  PiS: "PiS",
  Lewica: "L",
  Polska2050: "P2050",
  Konfederacja: "Konf",
  Konfederacja_KP: "Konf",
};

export async function getMpPromiseAlignments(
  mpId: number,
  term = DEFAULT_TERM
): Promise<MpPromiseAlignments> {
  const sb = supabase();

  const { data: mpData, error: mpErr } = await sb
    .from("mps")
    .select("club_ref")
    .eq("term", term)
    .eq("mp_id", mpId)
    .maybeSingle();
  if (mpErr) throw mpErr;
  const clubRef = (mpData?.club_ref as string | null) ?? null;
  const partyCode = clubRef ? CLUB_TO_PARTY_CODE[clubRef] ?? null : null;

  if (!partyCode) {
    return { partyCode: null, rows: [], totalPromises: 0, alignedCount: 0, againstCount: 0 };
  }

  const { data: promisesData, error: prErr } = await sb
    .from("promises")
    .select("id, title, stance")
    .eq("party_code", partyCode)
    .limit(500);
  if (prErr) throw prErr;
  const promises = (promisesData ?? []) as Array<{ id: number; title: string; stance: PromiseStance }>;
  const promiseIds = promises.map((p) => p.id);
  if (promiseIds.length === 0) {
    return { partyCode, rows: [], totalPromises: 0, alignedCount: 0, againstCount: 0 };
  }

  const { data: candData, error: cErr } = await sb
    .from("promise_print_candidates")
    .select("promise_id, print_term, print_number, match_status")
    .in("promise_id", promiseIds)
    .eq("match_status", "confirmed")
    .eq("print_term", term)
    .limit(2000);
  if (cErr) throw cErr;
  const cands = (candData ?? []) as Array<{ promise_id: number; print_term: number; print_number: string }>;
  if (cands.length === 0) {
    return { partyCode, rows: [], totalPromises: 0, alignedCount: 0, againstCount: 0 };
  }

  const printNumbers = Array.from(new Set(cands.map((c) => c.print_number)));
  const { data: printsData, error: pErr } = await sb
    .from("prints")
    .select("id, term, number, short_title")
    .eq("term", term)
    .in("number", printNumbers)
    .limit(printNumbers.length);
  if (pErr) throw pErr;
  type Pr = { id: number; term: number; number: string; short_title: string | null };
  const prints = (printsData ?? []) as Pr[];
  const printByKey = new Map<string, Pr>();
  for (const p of prints) printByKey.set(`${p.term}/${p.number}`, p);

  const printIds = prints.map((p) => p.id);
  if (printIds.length === 0) {
    return { partyCode, rows: [], totalPromises: 0, alignedCount: 0, againstCount: 0 };
  }

  const { data: linksData, error: lErr } = await sb
    .from("voting_print_links")
    .select("voting_id, print_id, role")
    .in("print_id", printIds)
    .limit(printIds.length * 6);
  if (lErr) throw lErr;
  const links = (linksData ?? []) as Array<{ voting_id: number; print_id: number; role: string }>;
  // Pick best voting per print: prefer 'main', else first
  const bestVotingByPrint = new Map<number, number>();
  const sortedLinks = [...links].sort((a, b) => (a.role === "main" ? -1 : b.role === "main" ? 1 : 0));
  for (const l of sortedLinks) {
    if (!bestVotingByPrint.has(l.print_id)) bestVotingByPrint.set(l.print_id, l.voting_id);
  }
  const votingIds = Array.from(new Set(bestVotingByPrint.values()));

  // motion_polarity (mig 0087) is the polarity of the *motion*, not the bill —
  // NO on "wniosek o odrzucenie" is pro-bill. Computing alignment without it
  // mislabels every reject-motion vote.
  const votingMeta = new Map<number, { date: string | null; title: string; polarity: MotionPolarity | null }>();
  const mpVoteByVoting = new Map<number, VoteValue>();
  if (votingIds.length > 0) {
    const [vmRes, mvRes] = await Promise.all([
      sb.from("votings").select("id, date, title, motion_polarity").in("id", votingIds).limit(votingIds.length),
      sb
        .from("votes")
        .select("voting_id, vote")
        .eq("term", term)
        .eq("mp_id", mpId)
        .in("voting_id", votingIds)
        .limit(votingIds.length),
    ]);
    if (vmRes.error) throw vmRes.error;
    if (mvRes.error) throw mvRes.error;
    for (const v of (vmRes.data ?? []) as Array<{
      id: number;
      date: string | null;
      title: string | null;
      motion_polarity: MotionPolarity | null;
    }>) {
      votingMeta.set(v.id, { date: v.date, title: v.title ?? "", polarity: v.motion_polarity });
    }
    for (const v of (mvRes.data ?? []) as Array<{ voting_id: number; vote: string }>) {
      mpVoteByVoting.set(v.voting_id, v.vote as VoteValue);
    }
  }

  const candsByPromise = new Map<number, Array<{ printTerm: number; printNumber: string }>>();
  for (const c of cands) {
    const arr = candsByPromise.get(c.promise_id) ?? [];
    arr.push({ printTerm: c.print_term, printNumber: c.print_number });
    candsByPromise.set(c.promise_id, arr);
  }

  const rows: PromiseAlignmentRow[] = [];
  let alignedCount = 0;
  let againstCount = 0;
  for (const promise of promises) {
    const myCands = candsByPromise.get(promise.id);
    if (!myCands || myCands.length === 0) continue;
    const votes: PromiseAlignmentVote[] = [];
    for (const c of myCands) {
      const pr = printByKey.get(`${c.printTerm}/${c.printNumber}`);
      if (!pr) continue;
      const vid = bestVotingByPrint.get(pr.id);
      if (vid == null) {
        votes.push({
          votingId: -1,
          date: null,
          title: "(brak głosowania)",
          printTerm: c.printTerm,
          printNumber: c.printNumber,
          printShort: pr.short_title,
          vote: "NONE",
        });
        continue;
      }
      const meta = votingMeta.get(vid) ?? { date: null, title: "", polarity: null as MotionPolarity | null };
      const mpVote = (mpVoteByVoting.get(vid) ?? "ABSENT") as VoteValue;
      const alignment: PromiseAlignment = computePromiseAlignment(mpVote, meta.polarity, promise.stance);
      votes.push({
        votingId: vid,
        date: meta.date,
        title: meta.title,
        printTerm: c.printTerm,
        printNumber: c.printNumber,
        printShort: pr.short_title,
        vote: mpVote,
        alignment,
      });
      // KPI tiles count only definitive verdicts; neutral/absent excluded so
      // amendment-heavy promises don't dilute the percentage.
      if (alignment === "aligned") alignedCount++;
      else if (alignment === "opposed") againstCount++;
    }
    if (votes.length > 0) {
      // newest voting first
      votes.sort((a, b) => {
        const da = a.date ? Date.parse(a.date) : 0;
        const db = b.date ? Date.parse(b.date) : 0;
        return db - da;
      });
      rows.push({ promiseId: promise.id, promiseTitle: promise.title, votes });
    }
  }

  return {
    partyCode,
    rows,
    totalPromises: rows.length,
    alignedCount,
    againstCount,
  };
}

// ---------------------------------------------------------------------------
// MP office expense reports — "sprawozdania z wydatków biura poselskiego".
// One annual report per MP, loaded from mp_office_expense_reports + items.

export type MpOfficeExpenseCategory = {
  code: number;
  shortLabel: string;
  namePl: string;
  displayOrder: number;
};

export type MpOfficeExpenseItem = {
  categoryCode: number;
  shortLabel: string;
  namePl: string;
  amount: number;
  notes: string | null;
  // Per-category benchmark across all VERIFIED reports of the same year:
  // median amount among MPs who spent any non-zero on this category.
  // Used to surface notable deviations (e.g. "+22% niż mediana").
  categoryMedian: number | null;
  categoryNonzeroCount: number;
};

export type MpOfficeExpenseReport = {
  year: number;
  periodStart: string | null;
  periodEnd: string | null;
  fundsAllocated: number | null;
  fundsCarryover: number | null;
  fundsInterest: number | null;
  fundsTotal: number | null;
  fundsSpent: number | null;
  fundsRemaining: number | null;
  sourceUrl: string;
  publishedAt: string | null;
  approvedByPresidiumAt: string | null;
  items: MpOfficeExpenseItem[];
  // 'verified' iff sum(items) = funds_spent ±5 zł (or no funds_spent and
  // items in normal annual range). 'unverified' means the displayed
  // numbers disagree with the PDF — UI hides the item table in this case.
  dataConfidence: "verified" | "unverified";
};

function toNum(v: unknown): number | null {
  if (v == null) return null;
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? n : null;
}

export async function getMpOfficeExpenses(
  mpId: number,
  term = DEFAULT_TERM,
): Promise<MpOfficeExpenseReport | null> {
  const sb = supabase();

  const reportRes = await sb
    .from("mp_office_expense_reports")
    .select(
      "id, year, period_start, period_end, funds_allocated, funds_carryover, " +
      "funds_interest, funds_total, funds_spent, funds_remaining, " +
      "source_url, published_at, approved_by_presidium_at, data_confidence"
    )
    .eq("term", term)
    .eq("mp_id", mpId)
    .order("year", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (reportRes.error) throw reportRes.error;
  if (!reportRes.data) return null;

  const r = reportRes.data as unknown as {
    id: number;
    year: number;
    period_start: string | null;
    period_end: string | null;
    funds_allocated: number | string | null;
    funds_carryover: number | string | null;
    funds_interest: number | string | null;
    funds_total: number | string | null;
    funds_spent: number | string | null;
    funds_remaining: number | string | null;
    source_url: string;
    published_at: string | null;
    approved_by_presidium_at: string | null;
    data_confidence: "verified" | "unverified";
  };

  const [itemsRes, catsRes, statsRes] = await Promise.all([
    sb
      .from("mp_office_expense_items")
      .select("category_code, amount, notes")
      .eq("report_id", r.id)
      .limit(50),
    sb
      .from("mp_office_expense_categories")
      .select("code, name_pl, short_label, display_order")
      .order("display_order", { ascending: true })
      .limit(50),
    sb
      .from("mp_office_expense_category_stats")
      .select("category_code, n_nonzero, median_nonzero")
      .eq("term", term)
      .eq("year", r.year)
      .limit(50),
  ]);
  if (itemsRes.error) throw itemsRes.error;
  if (catsRes.error) throw catsRes.error;
  if (statsRes.error) throw statsRes.error;

  const cats = new Map<number, MpOfficeExpenseCategory>();
  for (const c of (catsRes.data ?? []) as Array<{
    code: number; name_pl: string; short_label: string; display_order: number;
  }>) {
    cats.set(c.code, {
      code: c.code,
      shortLabel: c.short_label,
      namePl: c.name_pl,
      displayOrder: c.display_order,
    });
  }

  const stats = new Map<number, { median: number | null; n: number }>();
  for (const s of (statsRes.data ?? []) as Array<{
    category_code: number; n_nonzero: number; median_nonzero: number | string | null;
  }>) {
    stats.set(s.category_code, {
      median: toNum(s.median_nonzero),
      n: s.n_nonzero ?? 0,
    });
  }

  const itemRows = (itemsRes.data ?? []) as Array<{
    category_code: number; amount: number | string; notes: string | null;
  }>;
  const items: MpOfficeExpenseItem[] = itemRows.map((it) => {
    const cat = cats.get(it.category_code);
    const st = stats.get(it.category_code);
    return {
      categoryCode: it.category_code,
      shortLabel: cat?.shortLabel ?? `Kategoria ${it.category_code}`,
      namePl: cat?.namePl ?? `Kategoria ${it.category_code}`,
      amount: toNum(it.amount) ?? 0,
      notes: it.notes,
      categoryMedian: st?.median ?? null,
      categoryNonzeroCount: st?.n ?? 0,
    };
  });
  items.sort((a, b) => {
    const oa = cats.get(a.categoryCode)?.displayOrder ?? a.categoryCode;
    const ob = cats.get(b.categoryCode)?.displayOrder ?? b.categoryCode;
    return oa - ob;
  });

  return {
    year: r.year,
    periodStart: r.period_start,
    periodEnd: r.period_end,
    fundsAllocated: toNum(r.funds_allocated),
    fundsCarryover: toNum(r.funds_carryover),
    fundsInterest: toNum(r.funds_interest),
    fundsTotal: toNum(r.funds_total),
    fundsSpent: toNum(r.funds_spent),
    fundsRemaining: toNum(r.funds_remaining),
    sourceUrl: r.source_url,
    publishedAt: r.published_at,
    approvedByPresidiumAt: r.approved_by_presidium_at,
    items,
    dataConfidence: r.data_confidence ?? "unverified",
  };
}

// Lightweight summary used by hero/metadata — single round-trip, no items.
// Returns the most recent year's total spent + confidence flag, so the MP
// profile can surface "wydał X zł na biuro w 2025" without paying the cost
// of fetching all 23 line items.
export type MpOfficeExpenseSummary = {
  year: number;
  totalSpent: number;
  dataConfidence: "verified" | "unverified";
};

export async function getMpOfficeExpenseSummary(
  mpId: number,
  term = DEFAULT_TERM,
): Promise<MpOfficeExpenseSummary | null> {
  const sb = supabase();
  // Only consider verified reports — both metadata and hero hide the amount
  // for 'unverified' rows, so returning one would just be wasted work. If the
  // MP has unverified 2025 but verified 2024, we surface the older year.
  const r = await sb
    .from("mp_office_expense_reports")
    .select("id, year, funds_spent, data_confidence")
    .eq("term", term)
    .eq("mp_id", mpId)
    .eq("data_confidence", "verified")
    .order("year", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (r.error) throw r.error;
  if (!r.data) return null;
  const row = r.data as unknown as {
    id: number;
    year: number;
    funds_spent: number | string | null;
    data_confidence: "verified" | "unverified";
  };
  // Prefer funds_spent from PDF (Razem). For jakglosuja-style reports where
  // funds_spent is null but items exist, sum items inline. Hero/metadata
  // both need a number; if neither is available, return null and the UI
  // hides the tile.
  let totalSpent = toNum(row.funds_spent);
  if (totalSpent == null) {
    const items = await sb
      .from("mp_office_expense_items")
      .select("amount")
      .eq("report_id", row.id)
      .limit(50);
    if (items.error) throw items.error;
    totalSpent = (items.data ?? []).reduce(
      (acc, it) => acc + (toNum((it as { amount: number | string }).amount) ?? 0),
      0,
    );
  }
  if (totalSpent == null || totalSpent <= 0) return null;
  return {
    year: row.year,
    totalSpent,
    dataConfidence: row.data_confidence ?? "unverified",
  };
}
