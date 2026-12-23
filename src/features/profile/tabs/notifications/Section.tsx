import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';

/** A card with an icon, a title and a badge. */
export const Section = ({
  icon: Icon,
  title,
  badge,
  children,
}: {
  icon: LucideIcon;
  title: string;
  badge?: ReactNode;
  children: ReactNode;
}) => (
  <section className="flex flex-col gap-4 rounded-xl border bg-card p-4">
    <header className="flex items-center gap-2 text-sm font-semibold">
      <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
        <Icon className="size-4" />
      </span>
      <span className="min-w-0 flex-1 truncate">{title}</span>
      {badge}
    </header>
    {children}
  </section>
);
