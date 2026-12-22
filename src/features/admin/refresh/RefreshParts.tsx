import { Button } from '@/components/ui/button';
import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

/** Parts shared by the two screens that reload data from playerzone (players and Bundesliga). */

/** A card with an icon and a title. */
export const TopicCard = ({
  icon: Icon,
  title,
  children,
}: {
  icon: LucideIcon;
  title: string;
  children: ReactNode;
}) => (
  <section className="flex flex-col gap-3 rounded-xl border bg-card p-4">
    <header className="flex items-center gap-2 text-sm font-semibold">
      <span className="flex size-7 items-center justify-center rounded-lg bg-primary/10 text-primary">
        <Icon className="size-4" />
      </span>
      {title}
    </header>
    {children}
  </section>
);

/** How far a run is, with a button to stop it. `texts` is the translation area of the screen. */
export const RunProgress = ({
  texts,
  done,
  total,
  children,
  onStop,
}: {
  texts: 'admin.playerzone' | 'admin.bundesliga';
  done: number;
  total: number;
  /** The progress in words. */
  children: ReactNode;
  onStop: () => void;
}) => {
  const { t } = useTranslation();
  const percent = total > 0 ? Math.round((done / total) * 100) : 0;
  return (
    <>
      <div
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={done}
        aria-label={t(`${texts}.progressLabel`)}
        className="h-2 overflow-hidden rounded-full bg-muted"
      >
        <div className="h-full bg-primary transition-[width]" style={{ width: `${percent}%` }} />
      </div>
      <p className="text-sm tabular-nums">{children}</p>
      <p className="text-xs text-muted-foreground">{t(`${texts}.keepOpen`)}</p>
      <Button variant="outline" className="w-full" onClick={onStop}>
        {t(`${texts}.stop`)}
      </Button>
    </>
  );
};
