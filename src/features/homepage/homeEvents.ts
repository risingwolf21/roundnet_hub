import { eventInThePast, type EventsUserView } from '@/types/supabaseTypes';
import { addDays } from 'date-fns';
import { needsAnswer } from '../events/eventStatus';

/** How many events the list below the next one shows. */
const UPCOMING_LIMIT = 5;
/** Events created a month ahead would pile up in the "waiting for your answer" count. */
const UNANSWERED_DAYS_AHEAD = 7;

/** What the home page shows of my events: the next one, a few more, and how many wait for my answer. */
export function homeEvents(events: EventsUserView[], now: Date) {
  const upcoming = events.filter((event) => !eventInThePast(event)).sort((a, b) => startTime(a) - startTime(b));
  const next = upcoming.find((event) => !event.isCancelled);
  const answerUntil = addDays(now, UNANSWERED_DAYS_AHEAD).getTime();
  return {
    next,
    following: upcoming.filter((event) => event !== next).slice(0, UPCOMING_LIMIT),
    unansweredCount: upcoming.filter((event) => needsAnswer(event) && startTime(event) <= answerUntil).length,
  };
}

const startTime = (event: EventsUserView) => new Date(event.startingDateTime).getTime();

/** The answer "I'm in": members in their trial attend as such. */
export const attendingState = (event: EventsUserView): EventAttendance =>
  event.user_group_role === 'trial' ? 'AttendingAsTrial' : 'Attending';
