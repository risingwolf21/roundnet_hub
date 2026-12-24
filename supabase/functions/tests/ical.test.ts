import { assertEquals } from '@std/assert';
import { buildCalendar, type FeedEvent } from '../ical/calendar.ts';

const event = (title: string, unanswered: boolean): FeedEvent => ({
  id: title,
  title,
  description: '',
  startingDateTime: '2026-12-24T18:00:00Z',
  endDateTime: '2026-12-24T20:00:00Z',
  place: 'null',
  unanswered,
});

const titlesIn = (calendar: string) => calendar.split('\r\n').filter((line) => line.startsWith('SUMMARY:'));

Deno.test('only events without an answer are marked in their title', () => {
  const calendar = buildCalendar([event('Zugesagt', false), event('Offen', true)], true);
  assertEquals(titlesIn(calendar), ['SUMMARY:Zugesagt', 'SUMMARY:Offen (ohne Antwort)']);
});
