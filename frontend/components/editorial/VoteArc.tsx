import styles from "./visuals.module.css";

export type Tally = { yes: number; no: number; abstain: number };
const KEYS = ["yes", "abstain", "no"] as const;
const tallyLabel = (v: Tally) => `${v.yes} za, ${v.no} przeciw, ${v.abstain} wstrzymało się`;

/** Rows of a half circle; each row gets dots in proportion to its length. */
function arcPoints(total: number): { x: number; y: number }[] {
  const rows = Math.max(3, Math.min(9, Math.round(Math.sqrt(total / 5.2))));
  const radii = Array.from({ length: rows }, (_, i) => 84 + i * (108 / (rows - 1)));
  const length = radii.reduce((a, b) => a + b, 0);
  const counts = radii.map(r => Math.floor(r / length * total));
  for (let left = total - counts.reduce((a, b) => a + b, 0), i = rows - 1; left > 0; left--, i = i ? i - 1 : rows - 1) counts[i]++;
  return radii.flatMap((r, row) => Array.from({ length: counts[row] }, (_, i) => {
    const turn = counts[row] === 1 ? 0.5 : i / (counts[row] - 1);
    return { turn, x: Math.round((200 - r * Math.cos(turn * Math.PI)) * 10) / 10, y: Math.round((200 - r * Math.sin(turn * Math.PI)) * 10) / 10 };
  })).sort((a, b) => a.turn - b.turn);
}

/** One dot is one vote cast. Dots are ordered by vote, not by seat. */
export function VoteArc({ vote, className }: { vote: Tally; className?: string }) {
  const total = vote.yes + vote.no + vote.abstain;
  if (total === 0) return null;
  const points = arcPoints(total);
  const paths = KEYS.map((key, i) => {
    const start = KEYS.slice(0, i).reduce((sum, k) => sum + vote[k], 0);
    return { key, d: points.slice(start, start + vote[key]).map(p => `M${p.x} ${p.y}h0`).join("") };
  });
  return <svg viewBox="0 0 400 210" role="img" aria-label={`Wynik głosowania: ${tallyLabel(vote)}`} className={`${styles.arc} ${className ?? ""}`}>
    {paths.map(p => p.d && <path key={p.key} d={p.d} data-vote={p.key} />)}
  </svg>;
}

/** Compact result: proportional bar with the exact numbers underneath. */
export function VoteBar({ vote }: { vote: Tally }) {
  const total = vote.yes + vote.no + vote.abstain;
  if (total === 0) return null;
  return <div className={styles.bar}>
    <div aria-hidden>{KEYS.map(key => vote[key] > 0 && <i key={key} data-vote={key} style={{ flexGrow: vote[key] }} />)}</div>
    <p><span><strong>{vote.yes}</strong> za</span>{vote.abstain > 0 && <span><strong>{vote.abstain}</strong> wstrz.</span>}<span><strong>{vote.no}</strong> przeciw</span></p>
  </div>;
}
