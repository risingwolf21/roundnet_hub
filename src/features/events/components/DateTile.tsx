import { visibleColor } from '@/features/groups/groupColor';
import { cn } from '@/lib/utils';
import { useTranslation } from 'react-i18next';

/** Weekday, day and month in the group's colour, like the date block on the event page. */
export const DateTile = ({ date, color, muted }: { date: Date; color?: string; muted: boolean }) => {
  const { i18n } = useTranslation();
  const lang = i18n.resolvedLanguage;
  return (
    <div
      className={cn(
        'flex size-12 shrink-0 flex-col items-center justify-center rounded-lg',
        muted ? 'bg-muted text-muted-foreground' : 'bg-[color:var(--group-color)]/10 text-[color:var(--group-color)]'
      )}
      style={{ '--group-color': visibleColor(color) ?? 'var(--primary)' } as React.CSSProperties}
    >
      <span className="sr-only">{new Intl.DateTimeFormat(lang, { dateStyle: 'full' }).format(date)}</span>
      <span aria-hidden className="text-[10px] font-semibold uppercase leading-tight">
        {new Intl.DateTimeFormat(lang, { weekday: 'short' }).format(date)}
      </span>
      <span aria-hidden className="text-lg font-bold leading-none tabular-nums">
        {date.getDate()}
      </span>
      <span aria-hidden className="text-[10px] uppercase leading-tight">
        {new Intl.DateTimeFormat(lang, { month: 'short' }).format(date)}
      </span>
    </div>
  );
};
