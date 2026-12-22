"use client";

import Link from "next/link";
import { useProfile } from "@/lib/profile";

/** Shortcut for a reader who already saved a postcode. */
export function SavedDistrict() {
  const { district, hydrated } = useProfile();
  return hydrated && district ? <Link href={`/posel?okreg=${district.num}`}>Twój okręg: {district.name}</Link> : null;
}
