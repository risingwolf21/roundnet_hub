import { isAfter, isBefore } from 'date-fns';
import { EventTable } from 'types/supabase';

const MIN_TITLE_LENGTH = 6;

/** Each problem is also the name of its message in the translations (`events.creation.<problem>`). */
export type EventProblem =
  | 'startDateCannotBeNull'
  | 'noGroupSelected'
  | 'answerDeadlineAfterStart'
  | 'answerStartAfterStart'
  | 'answerStartAfterDeadline'
  | 'titleTooShort'
  | 'descriptionEmpty'
  | 'endBeforeStart'
  | 'meetingTimeBeforeStartTime';

/**
 * Everything that keeps the event from being saved. The fields show their own problem, and saving names
 * the first one in this order.
 */
export const findEventProblems = (event: EventTable): EventProblem[] => {
  const { startingDateTime: start, endDateTime: end, meetingDateTime: meeting, answerStart, answerDeadline } = event;
  if (!start) return ['startDateCannotBeNull'];

  const problems: EventProblem[] = [];
  if (!event.group) problems.push('noGroupSelected');
  if (answerDeadline && isAfter(answerDeadline, start)) problems.push('answerDeadlineAfterStart');
  if (answerStart && !isBefore(answerStart, start)) problems.push('answerStartAfterStart');
  if (answerStart && answerDeadline && isAfter(answerStart, answerDeadline)) problems.push('answerStartAfterDeadline');
  if ((event.title ?? '').length < MIN_TITLE_LENGTH) problems.push('titleTooShort');
  if (!event.description) problems.push('descriptionEmpty');
  if (!isAfter(end, start)) problems.push('endBeforeStart');
  if (meeting && isAfter(meeting, start)) problems.push('meetingTimeBeforeStartTime');
  return problems;
};
