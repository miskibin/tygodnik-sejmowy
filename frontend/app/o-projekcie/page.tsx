import type { Metadata } from "next";
import Image from "next/image";
import type { ReactNode } from "react";
import { PatroniteTrackedLink } from "@/components/chrome/PatroniteTrackedLink";
import { DirectoryPage } from "@/components/directory/Directory";
import { getInfraCosts } from "@/lib/db/budzet";
import { pluralPl } from "@/lib/format/relative-pl";
import { getPatroniteStats } from "@/lib/patronite";

export const metadata: Metadata = {
  title: "O projekcie",
  description: "Kto tworzy Tygodnik Sejmowy, skąd pochodzą dane, do czego używamy AI i ile kosztuje utrzymanie serwisu.",
  alternates: { canonical: "/o-projekcie" },
};

const TEAM = [
  { photo: "/michal-skibinski.jpg", name: "Michał Skibiński", body: "Tworzy serwis: pobieranie danych z Sejmu, bazę, streszczenia, stronę i teksty." },
  { photo: "/michal-sulawiak.jpg", name: "Michał Sulawiak", body: "Udostępnia serwer i utrzymuje infrastrukturę. Doradza w sprawie architektury i kierunku rozwoju." },
];

const NEVER: [string, string][] = [
  ["Rankingu „najaktywniejszych” posłów.", "Takie rankingi zachęcają do masowego składania pustych pytań dla statystyki."],
  ["Ocen partii: dobra lub zła.", "Podajemy liczby i źródła. Interpretacja należy do Ciebie."],
  ["Czatu udającego prawnika.", "Zmyślona porada prawna może zaszkodzić."],
  ["Komentarzy i forum.", "Miejsc do kłótni w internecie jest już dość."],
  ["Opłat za podstawowe funkcje.", "Patroni płacą, żeby serwis istniał. Każdy korzysta tak samo."],
];

const DECLARED_COSTS: [string, number][] = [
  ["Pobieranie danych i streszczenia AI", 100], ["Serwer, baza i hosting", 100], ["Narzędzia programistyczne", 400],
];

function Section({ title, children }: { title: string; children: ReactNode }) {
  return <section className="mt-12 border-t border-border pt-8">
    <h2 className="mb-4 font-display text-[26px] font-normal tracking-tight">{title}</h2>
    <div className="max-w-[68ch] space-y-4 text-base leading-relaxed text-secondary-foreground">{children}</div>
  </section>;
}

const zl = (amount: number) => `${amount.toLocaleString("pl-PL")} zł`;

export default async function AboutPage() {
  const [costs, patrons] = await Promise.all([
    getInfraCosts().catch(() => ({ rows: [], isEmpty: true })),
    getPatroniteStats().catch(() => null),
  ]);
  const byCategory = new Map<string, number>(costs.isEmpty ? DECLARED_COSTS : []);
  for (const row of costs.rows) if (row.month === costs.rows[0].month) byCategory.set(row.category, (byCategory.get(row.category) ?? 0) + row.zl);
  const total = [...byCategory.values()].reduce((a, b) => a + b, 0);

  return <DirectoryPage title="O projekcie" intro="Tygodnik Sejmowy pokazuje zwykłym językiem, co Sejm uchwalił, co odrzucił i co to zmienia. Nie finansuje go partia, grant ani reklama, tylko czytelnicy.">
    <Section title="Skąd pochodzą dane">
      <p>Druki, głosowania, stenogramy, komisje i akty prawne pobieramy codziennie z oficjalnych publikacji Sejmu, Dziennika Ustaw i Monitora Polskiego. Przy każdej sprawie jest odnośnik do dokumentu źródłowego.</p>
    </Section>
    <Section title="Do czego używamy AI">
      <p>AI pisze krótkie tytuły i streszczenia, przypisuje tematy oraz tworzy część ilustracji. Wyniki głosowań, daty i etapy prac pochodzą wprost z danych Sejmu.</p>
      <p>Streszczenie może zawierać błąd. Jeśli coś się nie zgadza, sprawdź dokument i <a className="underline underline-offset-4" href="https://github.com/miskibin/tygodnik-sejmowy/issues/new" target="_blank" rel="noopener noreferrer">daj nam znać</a>.</p>
    </Section>
    <Section title="Czego nie zrobimy">
      <ul className="space-y-3">{NEVER.map(([what, why]) => <li key={what}><strong className="font-semibold text-foreground">{what}</strong> {why}</li>)}</ul>
    </Section>
    <Section title="Zespół">
      <ul className="space-y-6">{TEAM.map(person => <li key={person.name} className="flex items-start gap-5">
        <Image src={person.photo} alt="" width={80} height={80} className="size-20 shrink-0 rounded-md object-cover" />
        <div><h3 className="font-semibold text-foreground">{person.name}</h3><p>{person.body}</p></div>
      </li>)}</ul>
    </Section>
    <Section title="Koszty i wsparcie">
      <p>{costs.isEmpty ? "Szacunkowe koszty miesięczne podane przez zespół:" : `Koszty z ostatniego rozliczonego miesiąca (${new Date(costs.rows[0].month).toLocaleDateString("pl-PL", { month: "long", year: "numeric" })}):`}</p>
      <table className="w-full max-w-md text-base"><tbody>
        {[...byCategory].map(([label, amount]) => <tr key={label} className="border-b border-border"><td className="py-2">{label}</td><td className="py-2 text-right tabular-nums">{zl(amount)}</td></tr>)}
        <tr className="font-semibold text-foreground"><td className="py-2">Razem</td><td className="py-2 text-right tabular-nums">{zl(total)}</td></tr>
      </tbody></table>
      {patrons?.ok ? <p>Obecnie {patrons.activeCount} {pluralPl(patrons.activeCount, ["patron wpłaca", "patronów wpłaca", "patronów wpłaca"])} łącznie {zl(patrons.monthlyAmount)} miesięcznie.</p>
        : <p>Aktualny stan wpłat jest na profilu w serwisie Patronite.</p>}
      <PatroniteTrackedLink placement="about" className="inline-flex min-h-11 items-center rounded-md bg-foreground px-5 text-sm font-semibold text-background">Wesprzyj na Patronite</PatroniteTrackedLink>
    </Section>
  </DirectoryPage>;
}
