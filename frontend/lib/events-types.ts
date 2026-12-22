// Pure types + client-safe helpers shared between server data layer
// (lib/db/events.ts) and client components (e.g. BriefList).
//
// No "server-only" import — this file may run in the client bundle.

import type { TopicId } from "@/lib/topics";


import type { MotionPolarity } from "@/lib/promiseAlignment";


// Event type discriminator. Mirrors event_type values in
// weekly_events_v (supabase/migrations/0062_weekly_event_views.sql).
export type EventType =
  | "print"
  | "vote"
  | "eli_inforce"
  | "late_interpellation"
  | "viral_quote";

type AffectedGroupRaw = {
  tag: string;
  severity: "low" | "medium" | "high";
  est_population: number | null;
};

export type PrintTopQuoteRaw = {
  statement_id: number;
  mp_id: number | null;
  speaker_name: string;
  function: string | null;
  viral_quote: string;
  viral_score: number | null;
  // Enriched after MP join in lib/db/events.ts.
  photo_url?: string | null;
  klub?: string | null;
};

export type PrintEventPayload = {
  print_id: number;
  number: string;
  short_title: string | null;
  title: string;
  impact_punch: string | null;
  summary_plain: string | null;
  citizen_action: string | null;
  affected_groups: AffectedGroupRaw[] | null;
  persona_tags: string[] | null;
  topic_tags: string[] | null;
  change_date: string | null;
  document_category: string | null;
  // Enriched in lib/db/events.ts after fetch — view payload doesn't carry these.
  stance?: string | null;
  stance_confidence?: number | null;
  sponsor_authority?: string | null;
  // Latest process_stages.stage_type for the print's process. Drives the
  // 6-step ProcessStageBar atom in tygodnik feed.
  current_stage_type?: string | null;
  process_passed?: boolean | null;
  // Highest-viral statement linked to this print (via statement_print_links)
  // from the current sitting. Used as the right-side QuoteCard on print
  // rows that don't have a merged voting. Null when there's no linked
  // viral statement.
  top_quote?: PrintTopQuoteRaw | null;
};

export type LinkedPrint = {
  print_id: number;
  number: string;
  short_title: string | null;
  role: string;
  // Enriched in lib/db/events.ts after fetch — gives the voting card its
  // "DOTYCZY CIĘ, JEŚLI" callout (same one print cards show), so a citizen
  // skimming the feed instantly knows what the vote was actually about.
  impact_punch?: string | null;
};

export type ClubTallyRaw = {
  club_short: string;
  club_name: string;
  yes: number;
  no: number;
  abstain: number;
  not_voting: number;
  total: number;
};

export type VoteSeatRaw = {
  mp_id: number;
  club_ref: string | null;
  vote: string;
};

export type VoteEventPayload = {
  voting_id: number;
  voting_number: number;
  sitting: number;
  sitting_day: number;
  date: string;
  title: string;
  topic: string;
  yes: number;
  no: number;
  abstain: number;
  not_participating: number;
  total_voted: number;
  // Enriched in lib/db/events.ts after fetch from votings.
  majority_votes?: number | null;
  motion_polarity?: MotionPolarity | null;
  linked_prints: LinkedPrint[];
  club_tally: ClubTallyRaw[];
  // Enriched in lib/db/events.ts after fetch — per-MP votes for hemicycle.
  seats?: VoteSeatRaw[];
};

// Mirrors compute_act_kind() in supabase/migrations/0077_acts_act_kind.sql.
// Used to split "Wchodzi w życie" into new-law vs republication sub-sections.
export type ActKind =
  | "ustawa_nowa"
  | "nowelizacja"
  | "tekst_jednolity"
  | "obwieszczenie"
  | "rozporzadzenie"
  | "uchwala_sejmu"
  | "inne";

export type EliInforceEventPayload = {
  act_id: number;
  eli_id: string;
  publisher: string;
  year: number;
  position: number;
  type: string;
  act_kind: ActKind | null;
  title: string;
  short_title: string | null;
  in_force: string | null;
  legal_status_date: string | null;
  announcement_date: string | null;
  promulgation_date: string | null;
  display_address: string | null;
  keywords: string[] | null;
};

export type LateInterpellationAuthor = {
  mp_id: number;
  first_last_name: string | null;
  // Enriched in lib/db/events.ts after fetch — Supabase view doesn't carry these.
  photo_url?: string | null;
  klub?: string | null;
  district?: number | null;
};

export type LateInterpellationEventPayload = {
  question_id: number;
  kind: "interpellation" | "written";
  num: number;
  title: string;
  sent_date: string;
  answer_delayed_days: number;
  recipient_titles: string[];
  authors: LateInterpellationAuthor[];
};

export type ViralQuoteEventPayload = {
  statement_id: number;
  speaker_name: string;
  function: string | null;
  mp_id: number | null;
  date: string;
  start_datetime: string | null;
  viral_quote: string | null;
  viral_reason: string | null;
  tone: string | null;
  topic_tags: string[] | null;
  mentioned_entities: {
    mps?: string[];
    parties?: string[];
    ministers?: string[];
    prints?: string[];
  } | null;
  key_claims: string[] | null;
  addressee: string | null;
  summary_one_line: string | null;
  /** Order of this speech in the day's transcript (`proceeding_statements.num`). */
  statement_num?: number | null;
  /** Official Sejm proceedings title for the sitting (`proceedings.title`). */
  proceeding_title?: string | null;
  /** Agenda point being debated when the statement was spoken — resolved
   * server-side via `viral_quote_events_v` lateral join to the next "Pkt. N ..."
   * voting after `start_datetime`. NULL when no matching voting (debate-only
   * agenda item or statement after the last vote of the day). */
  agenda_point_title?: string | null;
  // Enriched in lib/db/events.ts after fetch.
  photo_url?: string | null;
  klub?: string | null;
  district?: number | null;
};

type EventCommon = {
  term: number;
  sittingNum: number;
  eventDate: string | null;
  impactScore: number;
  sourceUrl: string;
};

export type WeeklyEvent =
  | (EventCommon & { eventType: "print"; payload: PrintEventPayload })
  | (EventCommon & { eventType: "vote"; payload: VoteEventPayload })
  | (EventCommon & { eventType: "eli_inforce"; payload: EliInforceEventPayload })
  | (EventCommon & { eventType: "late_interpellation"; payload: LateInterpellationEventPayload })
  | (EventCommon & { eventType: "viral_quote"; payload: ViralQuoteEventPayload });

export type SittingInfo = {
  term: number;
  sittingNum: number;
  title: string;
  firstDate: string;
  lastDate: string;
  printCount: number;
  eventCount: number;
  topTopics: TopicId[];
};

export type NextSittingInfo = {
  term: number;
  sittingNum: number;
  firstDate: string; // YYYY-MM-DD (Europe/Warsaw)
  lastDate: string;
  isActive: boolean;
};

const TOPIC_ALLOWED = new Set<string>([
  "sady-prawa", "bezpieczenstwo-obrona", "biznes-podatki",
  "praca-zus", "zdrowie", "edukacja-rodzina", "emerytury",
  "rolnictwo-wies", "mieszkanie-media", "transport", "srodowisko-klimat",
]);

export function topicsFromDb(raw: string[] | null | undefined): TopicId[] {
  if (!raw) return [];
  return raw.filter((t) => TOPIC_ALLOWED.has(t)) as TopicId[];
}
