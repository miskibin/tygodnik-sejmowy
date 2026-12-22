import Link from "next/link";

export type ContextItem = {
  id: number;
  num: number;
  speakerName: string | null;
  function: string | null;
  startDatetime: string | null;
  preview: string | null; // viral_quote ?? summary_one_line ?? null
  isCurrent: boolean;
};

function truncate(s: string, max = 90): string {
  if (s.length <= max) return s;
  return s.slice(0, max - 1).trimEnd() + "…";
}

// Vertical 5-row strip showing the surrounding statements in the same
// proceeding day (prev2, prev1, THIS, next1, next2). Renders fewer rows at
// the start/end of a day. Each non-current row links to its own /mowa page.
export function StatementContextStrip({ items }: { items: ContextItem[] }) {
  if (items.length === 0) return null;
  return (
    <div>
      <ol className="m-0 p-0 list-none">
        {items.map((it) => {
          const preview = it.preview ? truncate(it.preview, 160) : it.function ?? null;
          const speaker = it.speakerName ?? "—";
          const isCurrent = it.isCurrent;

          const inner = (
            <div
              className={
                "py-3 px-4 " +
                (isCurrent
                  ? "border-l-2 border-foreground bg-muted"
                  : "border-l-2 border-transparent hover:bg-muted")
              }
            >
              <div className="min-w-0">
                <div
                  className={
                    "text-[15px] " +
                    (isCurrent
                      ? "font-semibold text-foreground"
                      : "text-secondary-foreground")
                  }
                >
                  {speaker}
                  {isCurrent && (
                    <span className="ml-2 text-[12px] text-muted-foreground font-medium">
                      ta wypowiedź
                    </span>
                  )}
                </div>
                {preview && (
                  <div className="text-[14px] text-muted-foreground leading-snug mt-0.5">
                    {preview}
                  </div>
                )}
              </div>
            </div>
          );

          return (
            <li key={it.id} className="m-0">
              {isCurrent ? (
                inner
              ) : (
                <Link
                  href={`/mowa/${it.id}`}
                  className="block no-underline text-inherit"
                  aria-label={`Wypowiedź ${it.num}: ${speaker}`}
                >
                  {inner}
                </Link>
              )}
            </li>
          );
        })}
      </ol>
    </div>
  );
}
