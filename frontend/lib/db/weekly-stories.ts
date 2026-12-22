import "server-only";
import { unstable_cache } from "next/cache";
import { supabase } from "@/lib/supabase";
import {
  buildWeeklyStories, printNumbers, transcriptContext,
  type StoryImage, type StoryPrint, type StoryStatement, type StoryVote, type WeeklyStory,
} from "@/lib/weekly-stories";

export type WeeklyEdition = { stories: WeeklyStory[]; voteCount: number; speechCount: number; planned: boolean };

async function loadWeeklyEdition(term: number, sitting: number): Promise<WeeklyEdition> {
  const sb = supabase();
  const { data: proceeding, error } = await sb.from("proceedings").select("id").eq("term", term).eq("number", sitting).maybeSingle();
  if (error) throw error;
  if (!proceeding) return { stories: [], voteCount: 0, speechCount: 0, planned: false };
  const { data: days, error: daysError } = await sb.from("proceeding_days").select("id").eq("proceeding_id", proceeding.id);
  if (daysError) throw daysError;
  const dayIds = (days ?? []).map(d => d.id);
  // Read all pages: a sitting often exceeds PostgREST's 1000-row ceiling.
  // Full bodies stay on the server, only selected verbatim quotes reach the UI.
  async function statements(): Promise<StoryStatement[]> {
    if (!dayIds.length) return [];
    const out: StoryStatement[] = [];
    for (let offset = 0; ; offset += 500) {
      const { data, error } = await sb.from("proceeding_statements")
        .select("id, body_text, speaker_name, function, mp_id, rapporteur, viral_quote, viral_score, summary_one_line, topic_tags")
        .eq("term", term).in("proceeding_day_id", dayIds).order("id").range(offset, offset + 499);
      if (error) throw error;
      out.push(...(data ?? []) as StoryStatement[]);
      if ((data?.length ?? 0) < 500) return out;
    }
  }
  async function ballots(): Promise<StoryVote[]> {
    const out: StoryVote[] = [];
    for (let offset = 0; ; offset += 500) {
      const { data, error } = await sb.from("voting_list_v")
        .select("id, voting_number, title, topic, description, short_title, date, yes, no, abstain, majority_votes, motion_polarity, kind, options")
        .eq("term", term).eq("sitting", sitting).order("voting_number").range(offset, offset + 499);
      if (error) throw error;
      out.push(...(data ?? []) as unknown as StoryVote[]);
      if ((data?.length ?? 0) < 500) return out;
    }
  }
  const [speeches, votes] = await Promise.all([statements(), ballots()]);
  const numbers = [...new Set([
    ...speeches.flatMap(s => transcriptContext(s.body_text)?.printNumbers ?? []),
    ...votes.flatMap(v => printNumbers(`${v.title} ${v.topic ?? ""}`)),
  ])];
  const prints: StoryPrint[] = [];
  for (let i = 0; i < numbers.length; i += 100) {
    const { data, error } = await sb.from("prints")
      .select("id, number, title, short_title, impact_punch, summary_plain, topic_tags, persona_tags, document_category, is_meta_document")
      .eq("term", term).in("number", numbers.slice(i,i+100));
    if (error) throw error;
    prints.push(...(data ?? []) as StoryPrint[]);
  }
  // Optional media never prevents readers from accessing an edition.
  if (prints.length) {
    const { data: images, error: imageError } = await sb.from("print_images")
      .select("print_id,image").eq("status", "matched").in("print_id", prints.map(p => p.id));
    if (imageError) console.warn("Weekly images unavailable:", imageError.code);
    else {
      const byId = new Map((images ?? []).map(row => [row.print_id, storyImage(row.image)]));
      for (const print of prints) print.image = byId.get(print.id) ?? null;
    }
  }
  return { stories: buildWeeklyStories(term, speeches, votes, prints), voteCount: votes.length, speechCount: speeches.length, planned: speeches.length === 0 && votes.length === 0 };
}

// Earlier plans fell back to office still lifes, which fit every bill and
// illustrate none. The vote chart takes their place.
const FILLER = /\b(paper|envelope|folder|document|notebook|pen|gavel|dongle|advertising panel|notice panel|planner|answer sheet|kopert\w*|teczk\w*|dokument\w*)\b/i;

type StoredImage = StoryImage & { metadata?: { plan?: { subject?: string; prompt?: string } } };
function storyImage(stored: StoredImage): StoryImage | null {
  const { metadata, url, source_url, author, license, license_url, caption, alt, provider, width, height, date } = stored;
  const plan = metadata?.plan;
  if (provider === "generated" && FILLER.test(plan?.subject || plan?.prompt || "")) return null;
  return { url, source_url, author, license, license_url, caption, alt, provider, width, height, date };
}

export function getWeeklyEdition(term: number, sitting: number): Promise<WeeklyEdition> {
  return unstable_cache(() => loadWeeklyEdition(term, sitting), ["weekly-editorial-edition", "v13", String(term), String(sitting)], { revalidate: 300 })();
}
