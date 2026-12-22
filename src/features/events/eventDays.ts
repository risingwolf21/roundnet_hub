import { EventsUserView } from '@/types/supabaseTypes';
import { differenceInCalendarDays, format, parseISO } from 'date-fns';
import groupBy from 'lodash.groupby';

export type EventDay = {
  /** The day as "2026-06-05". */
  key: string;
  title: string;
  events: EventsUserView[];
};

/** Groups events by the day they start on, keeping their order. */
export const groupEventsByDay = (events: EventsUserView[], language: string | undefined): EventDay[] =>
  Object.entries(groupBy(events, (event) => format(event.startingDateTime, 'yyyy-MM-dd'))).map(([key, dayEvents]) => ({
    key,
    title: dayTitle(parseISO(key), language),
    events: dayEvents,
  }));

/** The full date, with "Today" / "Tomorrow" / "Yesterday" in front, e.g. "Today · Thursday, 5 June". */
const dayTitle = (day: Date, language: string | undefined) => {
  const fullDate = new Intl.DateTimeFormat(language, { weekday: 'long', day: 'numeric', month: 'long' }).format(day);
  const daysFromToday = differenceInCalendarDays(day, new Date());
  if (Math.abs(daysFromToday) > 1) return fullDate;

  const relative = new Intl.RelativeTimeFormat(language, { numeric: 'auto' }).format(daysFromToday, 'day');
  return `${relative.charAt(0).toLocaleUpperCase(language)}${relative.slice(1)} · ${fullDate}`;
};
