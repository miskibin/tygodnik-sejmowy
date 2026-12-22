import { ClubBadge } from "@/components/clubs/ClubBadge";
import { pluralPl } from "@/lib/format/relative-pl";
import type { ClubMove } from "@/lib/db/atlas";
import { SectionHead } from "./SectionHead";

const quarterLabel = (quarter: string) => {
  const date = new Date(quarter);
  return `${Math.floor(date.getUTCMonth() / 3) + 1}. kwartał ${date.getUTCFullYear()}`;
};

export function ClubMoves({ moves }: { moves: ClubMove[] }) {
  if (moves.length === 0) return null;
  const quarters = [...new Set(moves.map(move => move.quarter))];
  return <section>
    <SectionHead title="Kto zmieniał kluby" sub="Przejścia posłów między klubami w ostatnich kwartałach." />
    {quarters.map(quarter => <div key={quarter} className="mb-7">
      <h3 className="mb-1 text-[15px] font-semibold">{quarterLabel(quarter)}</h3>
      <ul>{moves.filter(move => move.quarter === quarter).map(move => <li key={`${move.from}-${move.to}`} className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-border py-3 text-[15px]">
        <ClubBadge klub={move.from} withLabel variant="logo" /><span aria-label="przechodzi do">→</span><ClubBadge klub={move.to} withLabel variant="logo" />
        <span className="ml-auto text-secondary-foreground">{move.count} {pluralPl(move.count, ["osoba", "osoby", "osób"])}</span>
      </li>)}</ul>
    </div>)}
  </section>;
}
