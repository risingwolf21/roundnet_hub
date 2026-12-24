import { visibleColor } from '@/features/groups/groupColor';
import { cn } from '@/lib/utils';
import { getISOWeek } from 'date-fns';
import { Ban, ChevronRight } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { GRID_WEEKS, SeriesCell } from './seriesGrid';
import { SeriesRow } from './seriesRows';

/** The series below each other with one column per week, so clashes and gaps are easy to see. */
export const SeriesTable = ({ rows, weeks }: { rows: SeriesRow[]; weeks: Date[] }) => {
  const { t } = useTranslation();
  return (
    <section
      aria-label={t('events.recurring.gridLabel', { weeks: GRID_WEEKS })}
      className="overflow-hidden rounded-xl border bg-card"
    >
      <WeekHeader weeks={weeks} />
      <div className="divide-y">
        {rows.map((row) => (
          <SeriesTableRow key={row.id} row={row} weeks={weeks} />
        ))}
      </div>
    </section>
  );
};

const WeekHeader = ({ weeks }: { weeks: Date[] }) => {
  const { t } = useTranslation();
  return (
    <div className="sticky top-0 z-10 border-b border-l-4 border-l-transparent bg-card/95 px-3 pt-1 backdrop-blur @3xl:pl-[calc(20rem+1.75rem)]">
      <div className="grid grid-cols-8 text-center text-[10px] font-medium text-muted-foreground tabular-nums">
        {weeks.map((week, index) => {
          const isThisWeek = index === 0;
          return (
            <div
              key={week.toISOString()}
              className={cn('py-1', isThisWeek && 'rounded-t-md bg-primary/10 font-semibold text-primary')}
            >
              {isThisWeek ? t('events.recurring.thisWeek') : t('events.recurring.week', { week: getISOWeek(week) })}
            </div>
          );
        })}
      </div>
    </div>
  );
};

/** One series; a tap opens its next event. */
const SeriesTableRow = ({ row, weeks }: { row: SeriesRow; weeks: Date[] }) => {
  const navigate = useNavigate();
  const color = visibleColor(row.group?.color) ?? 'var(--primary)';

  return (
    <button
      type="button"
      disabled={!row.nextEventId}
      onClick={() => navigate(`/training/event/${row.nextEventId}`)}
      className="flex w-full flex-col gap-2 border-l-4 px-3 py-3 text-left hover:bg-muted/40 disabled:hover:bg-transparent @3xl:flex-row @3xl:items-center @3xl:gap-4"
      style={{ borderLeftColor: color }}
    >
      <div className="flex min-w-0 items-start gap-2 @3xl:w-80 @3xl:shrink-0">
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-semibold">{row.title}</div>
          <div className="flex flex-wrap items-center gap-x-1.5 text-xs text-muted-foreground">
            <span className="font-medium text-foreground">{row.rhythm}</span>
            <span aria-hidden>·</span>
            <span>{row.when}</span>
          </div>
          <div className="mt-0.5 flex min-w-0 items-center gap-x-1.5 text-xs text-muted-foreground">
            {row.group && (
              <>
                <span className="size-2 shrink-0 rounded-full" style={{ backgroundColor: color }} />
                <span className="truncate">{row.group.name}</span>
                <span aria-hidden>·</span>
              </>
            )}
            <span className="shrink-0">{row.until}</span>
          </div>
        </div>
        {row.nextEventId && <ChevronRight className="mt-0.5 size-4 shrink-0 text-muted-foreground" />}
      </div>
      <div className="grid w-full flex-1 grid-cols-8" aria-hidden>
        {row.cells.map((cell, index) => (
          <WeekCell key={weeks[index].toISOString()} cell={cell} color={color} isThisWeek={index === 0} />
        ))}
      </div>
    </button>
  );
};

const WeekCell = ({ cell, color, isThisWeek }: { cell: SeriesCell; color: string; isThisWeek: boolean }) => (
  <div className={cn('flex h-7 items-center justify-center', isThisWeek && 'bg-primary/10')}>
    {cell === 'on' && <span className="size-3.5 rounded-full" style={{ backgroundColor: color }} />}
    {cell === 'off' && <span className="size-1.5 rounded-full bg-border" />}
    {cell === 'moved' && <span className="size-3.5 rounded-full border-2" style={{ borderColor: color }} />}
    {cell === 'cancelled' && <Ban className="size-4 text-destructive/70" />}
  </div>
);

/** What the signs in the week columns mean. */
export const SeriesLegend = () => {
  const { t } = useTranslation();
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 px-1 text-xs text-muted-foreground">
      <span className="flex items-center gap-1.5">
        <span className="size-3 rounded-full bg-primary" />
        {t('events.recurring.legendOccurrence')}
      </span>
      <span className="flex items-center gap-1.5">
        <span className="size-3 rounded-full border-2 border-primary" />
        {t('events.recurring.legendMoved')}
      </span>
      <span className="flex items-center gap-1.5">
        <Ban className="size-3.5 text-destructive/70" />
        {t('events.recurring.legendCancelled')}
      </span>
      <span className="flex items-center gap-1.5">
        <span className="size-1.5 rounded-full bg-border" />
        {t('events.recurring.legendNone')}
      </span>
    </div>
  );
};
