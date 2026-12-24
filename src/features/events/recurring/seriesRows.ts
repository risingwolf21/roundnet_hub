import { useSeriesOverview } from '@/tanstack/events';
import { TFunction } from 'i18next';
import { rhythmOf, SeriesCell, weekCells } from './seriesGrid';

type Series = NonNullable<ReturnType<typeof useSeriesOverview>['data']>[number];

/** One series as shown in the overview, with its texts ready in the user's language. */
export type SeriesRow = {
  id: string;
  title: string;
  rhythm: string;
  /** Weekday and time, e.g. "Mon 18:00–20:00". */
  when: string;
  until: string;
  group: { id: string; name: string; color: string } | null;
  cells: SeriesCell[];
  /** The event that opens on tap; null when the series has none left in the shown weeks. */
  nextEventId: string | null;
};

type RowContext = { weeks: Date[]; now: Date; language: string | undefined; t: TFunction };

/** The rows of the overview, ordered by weekday (Monday first), then time of day, then title. */
export const toSeriesRows = (series: Series[], context: RowContext): SeriesRow[] =>
  series
    .map((entry) => ({ row: toSeriesRow(entry, context), start: usualTimes(entry).start }))
    .sort(
      (a, b) =>
        daysSinceMonday(a.start) - daysSinceMonday(b.start) ||
        minuteOfDay(a.start) - minuteOfDay(b.start) ||
        a.row.title.localeCompare(b.row.title)
    )
    .map(({ row }) => row);

const toSeriesRow = (series: Series, { weeks, now, language, t }: RowContext): SeriesRow => {
  const { start, end } = usualTimes(series);
  const weekday = new Intl.DateTimeFormat(language, { weekday: 'short' });
  const time = new Intl.DateTimeFormat(language, { timeStyle: 'short' });
  const date = new Intl.DateTimeFormat(language, { day: 'numeric', month: 'numeric', year: 'numeric' });
  const nextEvent = series.occurrences.find((event) => !event.isCancelled && new Date(event.endDateTime) >= now);

  return {
    id: series.id,
    title: series.title,
    rhythm: rhythmText(series.rrule, t),
    when: `${weekday.format(start)} ${time.format(start)}${end ? `–${time.format(end)}` : ''}`,
    until: series.until
      ? t('events.recurring.until', { date: date.format(new Date(series.until)) })
      : t('events.recurring.noEnd'),
    group: series.fullGroup,
    cells: weekCells(series.occurrences, weeks),
    nextEventId: nextEvent?.id ?? null,
  };
};

/** Start and end as planned for the series. An event edited on its own may have moved, so others are preferred. */
const usualTimes = (series: Series): { start: Date; end: Date | null } => {
  const usualEvent = series.occurrences.find((event) => !event.detached) ?? series.occurrences[0];
  if (!usualEvent) return { start: new Date(series.dtstart), end: null };
  return { start: new Date(usualEvent.startingDateTime), end: new Date(usualEvent.endDateTime) };
};

const rhythmText = (rrule: string, t: TFunction) => {
  const rhythm = rhythmOf(rrule);
  if (rhythm.key === 'monthly' && rhythm.day) return t('events.recurring.monthlyOnDay', { day: rhythm.day });
  return t(`events.recurring.${rhythm.key}`, 'count' in rhythm ? { count: rhythm.count } : {});
};

// getDay() starts with Sunday = 0.
const daysSinceMonday = (date: Date) => (date.getDay() + 6) % 7;

const minuteOfDay = (date: Date) => date.getHours() * 60 + date.getMinutes();

export type SeriesGroup = { id: string; name: string; count: number };

/** The groups that have a series, by name, with their number of series. */
export const groupsOf = (rows: SeriesRow[]): SeriesGroup[] => {
  const groupsById = new Map<string, SeriesGroup>();
  for (const { group } of rows) {
    if (!group) continue;
    const count = (groupsById.get(group.id)?.count ?? 0) + 1;
    groupsById.set(group.id, { id: group.id, name: group.name, count });
  }
  return [...groupsById.values()].sort((a, b) => a.name.localeCompare(b.name));
};
