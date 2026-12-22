import { QuoteShareButton } from "./QuoteShareButton";

export function ViralQuote({ quote, ...share }: {
  quote: string; speakerName: string | null; photoUrl: string | null; mpId: number | null;
  clubRef: string | null; proceedingNumber: number | null; dayIdx: number | null; dayDate: string | null;
}) {
  return <figure className="mt-7 border-l-2 border-foreground pl-5">
    <blockquote className="font-serif text-[21px] leading-[1.45] sm:text-[24px]">„{quote}”</blockquote>
    <QuoteShareButton quote={quote} {...share} />
  </figure>;
}
