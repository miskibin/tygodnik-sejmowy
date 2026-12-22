import type { ReactNode } from "react";

/** One heading and optional evidence/scope line, shared by section directories. */
export function PageHeader({ title, children }: { title: string; children?: ReactNode }) {
  return <header className="mb-10">
    <h1 className="font-display text-[clamp(34px,4.6vw,56px)] font-normal leading-[1.08] tracking-[-0.035em]">{title}</h1>
    {children && <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{children}</p>}
  </header>;
}
