import type { ReactNode } from 'react';

export const StatsCard = ({ title, children }: { title: string; children: ReactNode }) => (
  <section className="flex flex-col gap-3 rounded-xl border bg-card p-4">
    <h2 className="text-sm font-semibold">{title}</h2>
    {children}
  </section>
);

/** The one big number of a card with what it means next to it. */
export const Headline = ({ value, label }: { value: ReactNode; label: string }) => (
  <p className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
    <span className="text-4xl leading-none font-semibold tabular-nums">{value}</span>
    <span className="text-xs text-muted-foreground">{label}</span>
  </p>
);

/** Shown instead of a card without numbers: what is missing and what to do about it. */
export const EmptyCard = ({ title, hint, action }: { title: string; hint: string; action?: ReactNode }) => (
  <section className="flex flex-col items-center gap-2 rounded-xl border border-dashed p-4 text-center">
    <h2 className="text-sm font-semibold">{title}</h2>
    <p className="text-xs text-balance text-muted-foreground">{hint}</p>
    {action}
  </section>
);
