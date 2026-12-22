import type { ProcessPhase } from "@/lib/db/process-directory";
import styles from "./visuals.module.css";

const STEPS = ["Sejm", "Senat", "Prezydent", "Koniec prac"];
const CURRENT: Record<Exclude<ProcessPhase, "closed">, number> = { sejm: 0, senate: 1, president: 2, done: 3 };

/** Where a bill is on its way through Sejm, Senate and the president. */
export function PhaseSteps({ phase, compact = false }: { phase: ProcessPhase; compact?: boolean }) {
  // A rejected or withdrawn bill can stop at any point, so no stage is claimed.
  if (phase === "closed") return null;
  const current = CURRENT[phase];
  return <ol className={styles.steps} data-compact={compact || undefined} aria-label={`Etap: ${STEPS[current]}`}>
    {STEPS.map((step, i) => <li key={step} data-state={phase === "done" || i < current ? "done" : i === current ? "current" : "next"}
      aria-current={i === current ? "step" : undefined}><span>{step}</span></li>)}
  </ol>;
}
