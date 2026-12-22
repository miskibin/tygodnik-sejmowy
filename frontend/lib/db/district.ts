import "server-only";
import { supabase } from "@/lib/supabase";

export type District = { num: number; name: string };

/** "50-001" and "50001" are postcodes; anything else is not. */
export function readPostcode(text: string): string | null {
  const match = text.trim().match(/^(\d{2})[-\s]?(\d{3})$/);
  return match ? `${match[1]}-${match[2]}` : null;
}

export async function getDistrictByPostcode(postcode: string): Promise<District | null> {
  const { data, error } = await supabase().from("district_postcodes")
    .select("districts:districts!inner(num,name)").eq("postcode", postcode).limit(1);
  if (error) throw error;
  const row = data?.[0] as unknown as { districts: District } | undefined;
  return row?.districts ?? null;
}

export async function getDistricts(term = 10): Promise<District[]> {
  const { data, error } = await supabase().from("districts").select("num,name").eq("term", term).order("num");
  if (error) throw error;
  return (data ?? []) as District[];
}
