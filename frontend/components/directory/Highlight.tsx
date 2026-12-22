import { Fragment } from "react";

/** Renders ts_headline output without trusting it as HTML. */
export function Highlight({ text }: { text: string }) {
  return <>{text.split(/<mark>(.*?)<\/mark>/gi).map((part, index) =>
    index % 2 ? <mark key={index} className="rounded-sm bg-highlight px-0.5 text-inherit">{part}</mark> : <Fragment key={index}>{part}</Fragment>)}</>;
}
