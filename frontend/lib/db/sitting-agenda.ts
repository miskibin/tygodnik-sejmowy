import "server-only";
import { supabase } from "@/lib/supabase";
import { readableTitle } from "@/lib/weekly-stories";

export type AgendaPoint = { ord: number; title: string; lead: string | null; prints: string[]; kind: "first" | "report" | "other" };

/** Published plan of a sitting; the order and content may still change. */
export async function getSittingAgenda(sitting: number, term = 10): Promise<AgendaPoint[]> {
  const sb = supabase();
  const { data: proceeding, error } = await sb.from("proceedings").select("id").eq("term", term).eq("number", sitting).maybeSingle();
  if (error) throw error;
  if (!proceeding) return [];
  const { data: items, error: itemsError } = await sb.from("agenda_items")
    .select("ord, title, agenda_item_prints(print_number)").eq("proceeding_id", proceeding.id).order("ord");
  if (itemsError) throw itemsError;
  const rows = (items ?? []) as unknown as { ord: number; title: string; agenda_item_prints: { print_number: string }[] }[];
  const numbers = [...new Set(rows.flatMap(row => row.agenda_item_prints.map(p => p.print_number)))];
  const { data: prints, error: printsError } = numbers.length
    ? await sb.from("prints").select("number, short_title, impact_punch, document_category").eq("term", term).in("number", numbers)
    : { data: [], error: null };
  if (printsError) throw printsError;
  const byNumber = new Map((prints ?? []).map(p => [p.number as string, p]));
  return rows.map(row => {
    const linked = row.agenda_item_prints.map(p => p.print_number).sort((a, b) => a.localeCompare(b, "pl", { numeric: true }));
    const project = linked.map(n => byNumber.get(n)).find(p => p && ["projekt_ustawy", "projekt_uchwaly"].includes(p.document_category));
    return {
      ord: row.ord, prints: project ? [project.number, ...linked.filter(n => n !== project.number)] : linked,
      title: project?.short_title || readableTitle(row.title), lead: project ? project.impact_punch || (project.short_title ? readableTitle(row.title) : null) : null,
      kind: /^Pierwsze czytanie/i.test(row.title) ? "first" : /^(?:Dodatkowe )?Sprawozdani/i.test(row.title) ? "report" : "other",
    };
  });
}
