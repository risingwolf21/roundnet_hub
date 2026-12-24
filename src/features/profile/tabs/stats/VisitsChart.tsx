import { useTranslation } from 'react-i18next';

/** One bar; `label` stands below it, `name` is what a screen reader says. */
export type VisitsBar = { label: string; name: string; visits: number };

/** Room above the highest bar for its number, in percent of the chart height. */
const HIGHEST_BAR = 80;

/** Bars of visited trainings, per month or per year; the number stands on the highest. */
export const VisitsChart = ({ bars }: { bars: VisitsBar[] }) => {
  const { t } = useTranslation();
  const most = Math.max(...bars.map((bar) => bar.visits));
  const values = bars.map((bar) => `${bar.name} ${bar.visits}`).join(', ');
  return (
    <div role="img" aria-label={t('profile.stats.chart', { values })} className="flex flex-col gap-1">
      <div className="flex h-24 items-end gap-1 border-b">
        {bars.map((bar) => (
          <div key={bar.name} className="flex h-full flex-1 flex-col items-center justify-end">
            {bar.visits === most && <span className="text-xs font-semibold tabular-nums">{bar.visits}</span>}
            <div className="w-full rounded-t bg-primary" style={{ height: `${(bar.visits / most) * HIGHEST_BAR}%` }} />
          </div>
        ))}
      </div>
      <div className="flex gap-1 text-center text-xs text-muted-foreground">
        {bars.map((bar) => (
          <span key={bar.name} className="flex-1">
            {bar.label}
          </span>
        ))}
      </div>
    </div>
  );
};
