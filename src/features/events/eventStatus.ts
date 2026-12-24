import type { SideBarTone } from '@/components/list/ListParts';
import {
  answerDeadlineExpired,
  answerNotOpenYet,
  eventHasStarted,
  eventInThePast,
  EventsUserView,
  isAttending,
  isWaiting,
} from '@/types/supabaseTypes';
import { addHours, format, isBefore, isSameDay } from 'date-fns';
import { TFunction } from 'i18next';

// What an event looks like in a list: its answer state, places, colour, hint and time.

export const isUnanswered = (event: EventsUserView) => event.user_state === null || event.user_state === 'Unanswered';

/** The user should answer now: nothing answered yet, and attending is still possible. */
export const needsAnswer = (event: EventsUserView) =>
  isUnanswered(event) &&
  !event.isCancelled &&
  !answerNotOpenYet(event) &&
  !answerDeadlineExpired(event) &&
  !eventHasStarted(event);

/** Cancelled or over: shown greyed out. */
export const isClosed = (event: EventsUserView) => event.isCancelled || eventInThePast(event);

export const isFull = (event: EventsUserView) =>
  !!event.maxAttendees && (event.attending_count ?? 0) >= event.maxAttendees;

/** The colour on the left edge of the event. readOnly: event of another group, where the user can't answer. */
export const eventTone = (event: EventsUserView, readOnly: boolean): SideBarTone => {
  if (event.isCancelled) return 'neutral';
  if (!readOnly && needsAnswer(event)) return 'warning';
  if (isAttending(event.user_state)) return 'success';
  if (event.user_state === 'Declined') return 'error';
  if (isWaiting(event.user_state) || event.user_state === 'RequestedAttendance') return 'info';
  return 'neutral';
};

/** An answer deadline this close is highlighted. */
const DEADLINE_SOON_HOURS = 24;

/** The one hint line of an unanswered event, most important first. */
export const answerHint = (event: EventsUserView, t: TFunction): { text: string; warn: boolean } | null => {
  if (!isUnanswered(event) || isClosed(event)) return null;
  if (isFull(event)) return { text: t('events.item.full'), warn: true };
  if (answerNotOpenYet(event)) {
    return { text: t('events.item.opensOn', { date: format(event.answerStart!, 'dd.MM. HH:mm') }), warn: false };
  }
  if (eventHasStarted(event) || !event.answerDeadline) return null;
  if (answerDeadlineExpired(event)) return { text: t('events.item.deadlinePassed'), warn: false };
  return {
    text: t('events.item.answerUntil', { date: format(event.answerDeadline, 'dd.MM. HH:mm') }),
    warn: isBefore(event.answerDeadline, addHours(new Date(), DEADLINE_SOON_HOURS)),
  };
};

/** "18:00 – 20:00" for a single day, with dates when the event spans days. */
export const eventTimeRange = (event: EventsUserView, language: string | undefined) => {
  const start = new Date(event.startingDateTime);
  const end = new Date(event.endDateTime);
  const startTime = format(start, 'HH:mm');
  const endTime = format(end, 'HH:mm');

  if (start.getTime() === end.getTime()) return startTime;
  if (isSameDay(start, end)) return `${startTime} – ${endTime}`;

  const date = new Intl.DateTimeFormat(language, { weekday: 'short', day: 'numeric', month: 'numeric' });
  return `${date.format(start)} ${startTime} – ${date.format(end)} ${endTime}`;
};
