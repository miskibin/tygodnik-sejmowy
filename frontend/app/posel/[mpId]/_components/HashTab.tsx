"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

const TABS: Record<string, string> = { wszystko: "glosowania", interpelacje: "interpelacje", wystapienia: "wystapienia", obietnice: "obietnice", wydatki: "wydatki" };

/** Old links to a tab used #wydatki; search engines and shared posts still do. */
export function HashTab({ path }: { path: string }) {
  const router = useRouter();
  useEffect(() => {
    const tab = TABS[window.location.hash.slice(1)];
    if (tab) router.replace(`${path}?widok=${tab}`);
  }, [path, router]);
  return null;
}
