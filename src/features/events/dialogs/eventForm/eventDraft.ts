import { formatDateToDatabase } from '@/utils';
import { add, Duration, isAfter, roundToNearestMinutes, set } from 'date-fns';
import { EventTable } from 'types/supabase';

/** What every section of the event form gets: the event being edited and a way to change some of its fields. */
export type EventSectionProps = {
  event: EventTable;
  changeEvent: (changes: Partial<EventTable>) => void;
};

const DEFAULT_LENGTH: Duration = { hours: 2 };

/** People can answer from this many days before the start, unless the creator changes or removes it. */
const ANSWERS_OPEN_DAYS_BEFORE = 5;

export const createEmptyEvent = () => {
  // The next full 5 minutes, matching the time picker's steps.
  const start = roundToNearestMinutes(new Date(), { nearestTo: 5, roundingMethod: 'ceil' });

  return {
    title: '',
    description: '',
    startingDateTime: formatDateToDatabase(start),
    meetingDateTime: null,
    endDateTime: formatDateToDatabase(add(start, DEFAULT_LENGTH)),
    recurrence: 'None',
    maxAttendees: null,
    max_trial_attendees: null,
    trials_open: false,
    needs_trainer: true,
    required_items: [] as number[],
    answerDeadline: null,
    answerStart: defaultAnswerStart(start),
    place: null,
  } as EventTable;
};

export const defaultAnswerStart = (eventStart: Date) =>
  formatDateToDatabase(add(eventStart, { days: -ANSWERS_OPEN_DAYS_BEFORE }));

/** One day before the start, or one hour before when that day has already passed. */
export const defaultAnswerDeadline = (eventStart: Date) => {
  const dayBefore = add(eventStart, { days: -1 });
  const isStillAhead = isAfter(dayBefore, new Date());
  return formatDateToDatabase(isStillAhead ? dayBefore : add(eventStart, { hours: -1 }));
};

/**
 * Moves the start and carries the end, the meet-up time and the start of sign-up along, so the event
 * keeps its length. `shift` moves one date by the same distance as the start.
 */
export const moveStart = (event: EventTable, newStart: Date, shift: (date: Date) => Date): Partial<EventTable> => {
  const moved = (date: string) => formatDateToDatabase(shift(new Date(date)));
  return {
    startingDateTime: formatDateToDatabase(newStart),
    endDateTime: moved(event.endDateTime),
    meetingDateTime: event.meetingDateTime && moved(event.meetingDateTime),
    answerStart: event.answerStart && moved(event.answerStart),
  };
};

/** `date` on the calendar day of `day`, at its own time of day. */
export const onDayOf = (day: Date, date: Date) =>
  set(date, { date: day.getDate(), month: day.getMonth(), year: day.getFullYear() });

export const repeats = (event: { recurrence?: string | null }) => !!event.recurrence && event.recurrence !== 'None';
