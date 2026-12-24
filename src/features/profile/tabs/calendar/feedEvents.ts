import { eventInThePast, type EventsUserView, isAttending } from '@/types/supabaseTypes';

/** Which events the subscription holds; each choice is its own feed file, so it is picked before subscribing. */
export type FeedScope = 'attending' | 'all';

/** The upcoming events the calendar feed holds: the same rule as calendar_feed_events in the database. */
export const feedEvents = (events: EventsUserView[], scope: FeedScope) =>
  events.filter((event) => {
    if (event.isCancelled || eventInThePast(event)) return false;
    return isAttending(event.user_state) || (scope === 'all' && event.user_state !== 'Declined');
  });
