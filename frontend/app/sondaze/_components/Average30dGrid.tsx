import type { PollAverageRow } from "@/lib/db/polls";
import { projectSeatsMap } from "@/lib/polls/seats";
import { partyColor, partyLabel, partyLogoSrc, RESIDUAL_CODES, SEJM_THRESHOLD_PCT } from "./partyMeta";

function fmtPct(n: number): string {
  return n.toLocaleString("pl-PL", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
}

export function Average30dGrid({ rows }: { rows: PollAverageRow[] }) {
  const main = rows.filter((r) => !RESIDUAL_CODES.has(r.party_code));
  const residual = rows.filter((r) => RESIDUAL_CODES.has(r.party_code));
  const seatsMap = projectSeatsMap(rows);
  // Universal x-axis cap so all CI bars share the same scale (max party + 4pp).
  const scaleMax = Math.max(40, Math.ceil((Math.max(0, ...main.map((r) => r.percentage_max_30d)) + 4) / 5) * 5);

  return (
    <section className="min-w-0">
      <div className="min-w-0">
        <p className="text-secondary-foreground text-[15px] leading-[1.6] max-w-[68ch] mb-6">
          Kropka to średnia, a pasek pokazuje najniższy i najwyższy wynik z ostatnich 30 dni.
        </p>

        <div className="border-t border-border">
        {main.map((r) => {
          const color = partyColor(r.party_code);
          const seatCount = seatsMap.get(r.party_code)?.seats ?? 0;
          const qualified = r.percentage_avg >= SEJM_THRESHOLD_PCT;
          const ciLow = Math.max(0, r.percentage_min_30d);
          const ciHigh = Math.min(scaleMax, r.percentage_max_30d);
          const ciLeft = (ciLow / scaleMax) * 100;
          const ciWidth = ((ciHigh - ciLow) / scaleMax) * 100;
          const avgLeft = (r.percentage_avg / scaleMax) * 100;
          return (
            <div
              key={r.party_code}
              className="py-4 sm:py-5 border-b border-border grid items-center gap-3 sm:gap-5 grid-cols-[1fr_auto] sm:[grid-template-columns:minmax(140px,180px)_minmax(0,1fr)_minmax(110px,130px)_minmax(80px,90px)] min-w-0"
            >
              {/* Identity */}
              <div className="flex items-center gap-3 min-w-0">
                {partyLogoSrc(r.party_code) ? (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img
                    src={partyLogoSrc(r.party_code)!}
                    alt=""
                    width={32}
                    height={32}
                    className="object-contain rounded-sm shrink-0"
                    style={{ background: "var(--background)", border: "1px solid var(--border)" }}
                  />
                ) : (
                  <span
                    className="inline-flex items-center justify-center font-sans font-semibold shrink-0 rounded-sm"
                    style={{ width: 32, height: 32, background: color, color: "var(--background)", fontSize: 12 }}
                  >
                    {r.party_code.slice(0, 3).toUpperCase()}
                  </span>
                )}
                <div className="min-w-0">
                  <div className="text-[16px] sm:text-[18px] font-medium leading-tight tracking-[-0.01em] truncate">
                    {r.party_code}
                  </div>
                  <div className="font-sans text-[12px] text-muted-foreground truncate">
                    {partyLabel(r.party_code) !== r.party_code && partyLabel(r.party_code)}
                  </div>
                </div>
              </div>

              {/* CI bar — desktop only; mobile shows simple percent below */}
              <div className="hidden sm:block relative h-6 min-w-0">
                <div className="absolute left-0 right-0 top-1/2 h-px bg-border" />
                <div
                  className="absolute top-[10px] h-1 rounded-sm"
                  style={{ left: `${ciLeft}%`, width: `${Math.max(0.5, ciWidth)}%`, background: color, opacity: 0.3 }}
                />
                <div
                  className="absolute top-[6px] w-2.5 h-2.5 rounded-full"
                  style={{
                    left: `calc(${avgLeft}% - 5px)`,
                    background: color,
                    border: "2px solid var(--background)",
                  }}
                />
                <span
                  aria-hidden
                  className="absolute top-[20px] font-mono text-[12px] text-muted-foreground"
                  style={{ left: `${(SEJM_THRESHOLD_PCT / scaleMax) * 100}%` }}
                >
                  {SEJM_THRESHOLD_PCT}%
                </span>
              </div>

              {/* Big percentage */}
              <div className="text-right">
                <span
                  className="font-medium tabular-nums"
                  style={{ fontSize: "clamp(1.5rem, 4vw, 2rem)", letterSpacing: "-0.02em", lineHeight: 1 }}
                >
                  {fmtPct(r.percentage_avg)}
                </span>
                <span className="font-mono text-[12px] text-muted-foreground ml-0.5">%</span>
                <div className="font-mono text-[12px] text-muted-foreground mt-1 hidden sm:block">
                  od {fmtPct(r.percentage_min_30d)} do {fmtPct(r.percentage_max_30d)}
                </div>
              </div>

              {/* Seats / threshold */}
              <div className="text-right">
                {qualified ? (
                  <>
                    <div
                      className="font-medium tabular-nums leading-none"
                      style={{ fontSize: "clamp(1.1rem, 2.6vw, 1.45rem)" }}
                    >
                      {seatCount}
                    </div>
                    <div className="font-mono text-[12px] text-muted-foreground mt-1">mandatów</div>
                  </>
                ) : (
                  <div className="text-[12px] text-muted-foreground tracking-wider leading-tight font-medium">
                    pod
                    <br />
                    progiem
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {residual.length > 0 && (
        <div className="mt-5 pt-3 border-t border-dashed border-border flex flex-wrap gap-x-5 gap-y-1.5 font-mono text-[12px] text-muted-foreground tracking-wide">
          <span className="font-medium">Pozostałe:</span>
          {residual.map((r) => (
            <span key={r.party_code}>
              <span className="text-secondary-foreground">{partyLabel(r.party_code)}</span>{" "}
              <span className="text-foreground font-semibold">{fmtPct(r.percentage_avg)}%</span>
            </span>
          ))}
        </div>
      )}
      </div>

    </section>
  );
}
