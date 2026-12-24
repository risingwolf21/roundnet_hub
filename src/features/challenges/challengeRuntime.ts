import { formatDateFromDatabaseNotNull } from '@/utils';
import { differenceInCalendarDays, isAfter } from 'date-fns';

type Dates = Pick<Challenge, 'start_date' | 'end_date'>;

/** From this many days before the end on, the badge warns. */
export const DAYS_TO_WARN = 3;

/** How long a challenge still runs. `daysLeft` is 0 or less on its last day. */
export type Runtime =
  | { phase: 'upcoming'; startsAt: Date }
  | { phase: 'open-ended' }
  | { phase: 'running'; daysLeft: number };

export const runtimeOf = ({ start_date, end_date }: Dates, now: Date): Runtime => {
  if (start_date && isAfter(new Date(start_date), now)) return { phase: 'upcoming', startsAt: new Date(start_date) };
  if (!end_date) return { phase: 'open-ended' };
  return { phase: 'running', daysLeft: differenceInCalendarDays(new Date(end_date), now) };
};

export const hasEnded = ({ end_date }: Dates, now: Date) =>
  !!end_date && isAfter(now, formatDateFromDatabaseNotNull(end_date));
