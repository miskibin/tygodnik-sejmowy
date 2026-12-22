"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  Command,
  CommandDialog,
  CommandInput,
  CommandList,
  CommandEmpty,
  CommandGroup,
  CommandItem,
  CommandSeparator,
} from "@/components/ui/command";
import { Highlight } from "@/components/directory/Highlight";
import { FTS_KIND_LABEL, FTS_KINDS, type FtsHit, type FtsKind } from "@/lib/db/fts-types";

const MAX_PER_KIND = 4;

export function GlobalSearchDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<FtsHit[]>([]);
  const [isPending, startTransition] = useTransition();
  const reqIdRef = useRef(0);

  // Reset on close
  useEffect(() => {
    if (!open) {
      setQuery("");
      setHits([]);
    }
  }, [open]);

  // Debounced search. Route Handler (GET /api/search) lets the browser
  // dedupe in-flight requests and we get to abort stale ones cleanly.
  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setHits([]);
      return;
    }
    const myId = ++reqIdRef.current;
    const controller = new AbortController();
    const handle = setTimeout(() => {
      startTransition(async () => {
        try {
          const resp = await fetch(
            `/api/search?q=${encodeURIComponent(trimmed)}&limit=25`,
            { signal: controller.signal },
          );
          if (!resp.ok) throw new Error(`status ${resp.status}`);
          const body = (await resp.json()) as { hits?: FtsHit[] };
          if (myId === reqIdRef.current) setHits(body.hits ?? []);
        } catch (err) {
          if ((err as Error)?.name === "AbortError") return;
          console.error("[GlobalSearch] fetch failed", err);
          if (myId === reqIdRef.current) setHits([]);
        }
      });
    }, 220);
    return () => {
      clearTimeout(handle);
      controller.abort();
    };
  }, [query]);

  const grouped = useMemo(() => {
    const map = new Map<FtsKind, FtsHit[]>();
    for (const h of hits) {
      const arr = map.get(h.kind) ?? [];
      arr.push(h);
      map.set(h.kind, arr);
    }
    return FTS_KINDS
      .map((k) => {
        const all = map.get(k) ?? [];
        return { kind: k, items: all.slice(0, MAX_PER_KIND), more: Math.max(0, all.length - MAX_PER_KIND) };
      })
      .filter((g) => g.items.length > 0);
  }, [hits]);

  const trimmed = query.trim();
  const showAllHref = trimmed.length >= 2 ? `/szukaj?q=${encodeURIComponent(trimmed)}` : null;

  function navigate(href: string) {
    onOpenChange(false);
    router.push(href);
  }

  return (
    <CommandDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Wyszukaj w Tygodniku"
      description="Szukaj ustaw, posłów, głosowań, komisji, obietnic i wypowiedzi."
      className="max-w-[min(960px,92vw)] sm:max-w-[min(960px,92vw)]"
    >
      <Command shouldFilter={false} className="rounded-xl">
      <CommandInput
        placeholder="Temat, ustawa, nazwisko posła"
        value={query}
        onValueChange={setQuery}
      />
      <CommandList className="max-h-[70vh]">
        {trimmed.length < 2 ? (
          <CommandEmpty>
            <span className="text-muted-foreground text-[12px]">
              Wpisz co najmniej 2 znaki, na przykład „mieszkania” albo nazwisko posła.
            </span>
          </CommandEmpty>
        ) : isPending && hits.length === 0 ? (
          <div className="py-6 text-center text-sm text-muted-foreground">Szukam…</div>
        ) : grouped.length === 0 ? (
          <CommandEmpty>
            <span className="text-muted-foreground text-[12px]">
              Brak wyników dla „{trimmed}”. Spróbuj innej frazy.
            </span>
          </CommandEmpty>
        ) : (
          grouped.map((g, gi) => (
            <div key={g.kind}>
              {gi > 0 && <CommandSeparator />}
              <CommandGroup heading={FTS_KIND_LABEL[g.kind]}>
                {g.items.map((h) => {
                  return (
                    <CommandItem
                      key={`${h.kind}:${h.id}`}
                      value={`${h.kind} ${h.id} ${h.label}`}
                      onSelect={() => navigate(h.href)}
                      className="flex flex-col items-start gap-0.5 py-2"
                    >
                      <div className="flex w-full items-baseline justify-between gap-3">
                        <span className="text-[14px] text-foreground line-clamp-1">
                          {h.label}
                        </span>
                        {h.meta && (
                          <span className="text-[12px] text-muted-foreground shrink-0">
                            {h.meta}
                          </span>
                        )}
                      </div>
                      {h.headline && h.headline !== h.label && (
                        <span className="text-[12px] text-muted-foreground line-clamp-2">
                          <Highlight text={h.headline} />
                        </span>
                      )}
                    </CommandItem>
                  );
                })}
              </CommandGroup>
            </div>
          ))
        )}
      </CommandList>
      {showAllHref && (
        <div className="border-t border-border px-3 py-2 flex items-center justify-between text-[11px] text-muted-foreground">
          <span>
            <kbd className="font-mono px-1 border border-border rounded">↵</kbd> aby otworzyć
            <span className="mx-1.5">·</span>
            <kbd className="font-mono px-1 border border-border rounded">esc</kbd> zamknij
          </span>
          <button
            type="button"
            onClick={() => navigate(showAllHref)}
            className="font-sans hover:text-foreground transition-colors"
          >
            Wszystkie wyniki →
          </button>
        </div>
      )}
      </Command>
    </CommandDialog>
  );
}
