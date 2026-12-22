"use client";

import { useRouter } from "next/navigation";

/** A select whose options are complete URLs. */
export function UrlSelect({ label, value, options }: { label: string; value: string; options: { href: string; label: string }[] }) {
  const router = useRouter();
  return <select aria-label={label} value={value} onChange={event => router.push(event.target.value, { scroll: false })}>
    {options.map(option => <option key={option.href} value={option.href}>{option.label}</option>)}
  </select>;
}
