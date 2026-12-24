import { applyTrialUsage, trialUsageDelta } from '@/features/trials/trialUsage';
import type { TrialStatus } from '@/repository/TrialRepository';
import { trialKeys } from './trialKeys';
import { trialAttendanceError } from '@/features/trials/trialErrors';
import { toast } from 'sonner';
import { t } from 'i18next';
import { DeleteEventType, EVENT_DATE_FIELDS } from '@/features/events/types';
import { attendanceMutationKey, AttendanceVariables, queryClient } from '@/lib/queryClient';
import { liveSetsOf, useLiveInvalidate } from '@/lib/useLiveInvalidate';
import { compressImage } from '@/features/announcements/imageResize';
import { EventChatRepository } from '@/repository/EventChatRepository';
import { EventRepository } from '@/repository/EventRepository';
import { GamesRepository } from '@/repository/GamesRepository';
import { Tables, TablesInsert, TablesUpdate } from '@/types/supabase-generated.types';
import { EventsUserView, FullAttendance, FullComment } from '@/types/supabaseTypes';
import { formatDateToDatabase } from '@/utils';
import { onlineManager, queryOptions, useMutation, useQuery } from '@tanstack/react-query';
import { isBefore } from 'date-fns';

export const eventKeys = {
  all: ['events'] as const,
  list: (fetchMode: 'past' | 'upcoming') => [...eventKeys.all, fetchMode] as const,
  other: () => [...eventKeys.all, 'other'] as const,
  visible: () => [...eventKeys.all, 'visible'] as const,
  coachingTrainers: (ids: string[]) => [...eventKeys.visible(), 'trainers', ids] as const,
  event: (id?: string) => [...eventKeys.all, id] as const,
  eventComments: (id?: string) => [...eventKeys.event(id), 'comments'] as const,
  eventBringOverview: (id?: string) => [...eventKeys.event(id), 'bringOverview'] as const,
  eventBringPledges: (id?: string) => [...eventKeys.event(id), 'bringPledges'] as const,
  eventBringItems: (id?: string) => [...eventKeys.event(id), 'bringItems'] as const,
  eventAttendance: (id?: string) => [...eventKeys.event(id), 'attendance'] as const,
  eventMatches: (id?: string) => [...eventKeys.event(id), 'matches'] as const,
  recurring: () => [...eventKeys.all, 'recurring'] as const,
  myStats: () => [...eventKeys.all, 'myStats'] as const,
};

const EVENT_LIST_MODES = ['past', 'upcoming'] as const;

/** The cached event lists an answer changes: both list modes and all visible events. */
const eventListKeys = () => [...EVENT_LIST_MODES.map((mode) => eventKeys.list(mode)), eventKeys.visible()];

type EventListSnapshot = Array<[ReturnType<typeof eventListKeys>[number], EventsUserView[] | undefined]>;

/**
 * Invalidates every events query (both lists, details, recurring series, ...). Mutations return this
 * promise from onSuccess/onSettled so `mutateAsync` only resolves once fresh server data is loaded.
 */
export const invalidateEvents = (excludeEventId?: string) =>
  queryClient.invalidateQueries({
    queryKey: eventKeys.all,
    predicate: excludeEventId ? (query) => query.queryKey[1] !== excludeEventId : undefined,
  });

const invalidateEventLists = () =>
  Promise.all([
    ...EVENT_LIST_MODES.map((mode) => queryClient.invalidateQueries({ queryKey: eventKeys.list(mode), exact: true })),
    // Prefix match: the coach page's events and its trainers.
    queryClient.invalidateQueries({ queryKey: eventKeys.visible() }),
  ]);

const cancelEventLists = () =>
  Promise.all(eventListKeys().map((key) => queryClient.cancelQueries({ queryKey: key, exact: true })));

const snapshotEventLists = (): EventListSnapshot =>
  eventListKeys().map((key) => [key, queryClient.getQueryData<EventsUserView[]>(key)]);

const restoreEventLists = (snapshot: EventListSnapshot) =>
  snapshot.forEach(([key, data]) => {
    if (data !== undefined) queryClient.setQueryData(key, data);
  });

const updateEventLists = (updater: (events: EventsUserView[]) => EventsUserView[]) =>
  eventListKeys().forEach((key) =>
    queryClient.setQueryData<EventsUserView[]>(key, (old) => (old ? updater(old) : old))
  );

/** Applies an optimistic change to an event in both lists and in its detail cache. */
const updateEventEverywhere = (eventId: string, updater: (event: EventsUserView) => EventsUserView) => {
  updateEventLists((events) => events.map((ev) => (ev.id === eventId ? updater(ev) : ev)));
  queryClient.setQueryData<EventsUserView | null>(eventKeys.event(eventId), (old) => (old ? updater(old) : old));
};

/**
 * Converts a table update into a shape that is safe to merge into `EventsUserView` cache entries:
 * `group` is a uuid in the table but a joined object in the view, so it is left to the refetch.
 */
const toOptimisticChanges = (
  changes: TablesUpdate<'events'>,
  { includeDates = true }: { includeDates?: boolean } = {}
): Partial<EventsUserView> => {
  const rest = { ...changes };
  delete rest.group;
  if (!includeDates) EVENT_DATE_FIELDS.forEach((field) => delete rest[field]);
  return rest as Partial<EventsUserView>;
};

/** Shared by useEvents and the start-up prefetch (AuthGate). */
export const eventsQueryOptions = (filter: 'past' | 'upcoming') =>
  queryOptions<EventsUserView[]>({
    queryKey: eventKeys.list(filter),
    queryFn: () => EventRepository.fetchUserEvents(filter),
    refetchOnWindowFocus: true,
  });

export const useEvents = (filter: 'past' | 'upcoming') => {
  return useQuery(eventsQueryOptions(filter));
};

/** Events of visible subgroups of the user's groups, view only. */
export const useOtherEvents = (enabled: boolean) =>
  useQuery<EventsUserView[]>({
    queryKey: eventKeys.other(),
    enabled,
    queryFn: () => EventRepository.fetchOtherEvents(),
  });

/** Upcoming events of all groups the user can see, also subgroups they are no member of. */
export const useVisibleEvents = () =>
  useQuery<EventsUserView[]>({
    queryKey: eventKeys.visible(),
    queryFn: () => EventRepository.fetchVisibleEvents(),
  });

/** Trainers of the given events. */
export const useTrainers = (eventIds: string[]) =>
  useQuery({
    queryKey: eventKeys.coachingTrainers(eventIds),
    enabled: eventIds.length > 0,
    queryFn: () => EventRepository.fetchTrainers(eventIds),
  });

export const useEvent = (eventId?: string) =>
  useQuery<EventsUserView | null>({
    queryKey: eventKeys.event(eventId),
    enabled: !!eventId,
    queryFn: () => EventRepository.fetchUserEvent(eventId!),
    refetchOnWindowFocus: true,
  });

/** Lives under the event's key, so joining the group (which invalidates all events) refetches it. */
export const useEventAccessInfo = (eventId?: string) =>
  useQuery({
    queryKey: [...eventKeys.event(eventId), 'access'] as const,
    enabled: !!eventId,
    queryFn: () => EventRepository.fetchEventAccessInfo(eventId!),
  });

/** Active series with their occurrences in [from, to) — the recurring-events overview. */
export const useSeriesOverview = (from: Date, to: Date) =>
  useQuery({
    queryKey: [...eventKeys.recurring(), from.toISOString()] as const,
    queryFn: () => EventRepository.fetchSeriesOverview(from, to),
  });

// Recurring Events v2 — series templates. Occurrences are expanded in the browser
// (src/lib/recurrence-expander) and applied via the expand_series RPC; create/edit of a
// recurring event writes the series template and re-expands.
export const useExpandRecurrences = () =>
  useMutation({
    meta: { suppressErrorToast: true },
    mutationFn: () => EventRepository.expandRecurrences(),
    onSuccess: () => invalidateEvents(),
  });

export const useCreateSeriesMutation = () =>
  useMutation({
    meta: { suppressErrorToast: true },
    mutationFn: (series: TablesInsert<'event_series'>) => EventRepository.createSeries(series),
    onSettled: () => invalidateEvents(),
  });

export const useUpdateSeriesMutation = () =>
  useMutation({
    meta: { suppressErrorToast: true },
    mutationFn: ({ key, patch }: { key: string; patch: TablesUpdate<'event_series'> }) =>
      EventRepository.updateSeriesByKey(key, patch),
    onSettled: () => invalidateEvents(),
  });

/** Live: published constellation rounds and score changes show up without a reload. */
export const useEventMatches = (eventId: string) => {
  const query = useQuery<FullMatch[]>({
    queryKey: eventKeys.eventMatches(eventId),
    queryFn: () => GamesRepository.fetchGamesForEvent(eventId),
  });
  useLiveInvalidate(
    'event-matches',
    // Sets have no event column, so they are filtered by the event's matches.
    [
      { schema: 'games', table: 'match', filter: `event=eq.${eventId}`, allDeletes: true },
      ...liveSetsOf((query.data ?? []).map((row) => row.id)),
    ],
    [eventKeys.eventMatches(eventId)]
  );
  return query;
};

export function useComments(eventId: string) {
  useLiveInvalidate(
    'comments',
    [{ table: 'event_comments', filter: `event=eq.${eventId}`, allDeletes: true }],
    [eventKeys.eventComments(eventId)]
  );

  return useQuery({
    queryKey: eventKeys.eventComments(eventId),
    refetchOnWindowFocus: true,
    queryFn: async () => {
      const comments = await EventRepository.fetchComments(eventId);

      const mainComments = comments
        .filter((comment) => !comment.reply_to)
        .map((comment) => ({
          ...comment,
          replies: comments.filter((reply) => reply.reply_to === comment.id),
        }));

      return mainComments;
    },
  });
}

export const useBringOverview = (eventId: string) =>
  useQuery<Tables<'event_bring_overview'>[]>({
    queryKey: eventKeys.eventBringOverview(eventId),
    queryFn: () => EventRepository.fetchBringOverview(eventId),
  });

export const useBringItems = (eventId?: string) =>
  useQuery<BringItems[]>({
    // Own key: sharing eventBringPledges with useBringPledges made the two queries overwrite
    // each other's cache (items vs. pledges), so other members' pledges never showed.
    queryKey: eventKeys.eventBringItems(eventId),
    enabled: !!eventId,
    staleTime: 60_000,
    queryFn: async () => {
      if (!eventId) return [];
      return EventRepository.fetchBringItems(eventId);
    },
  });

export const useBringPledges = (eventId: string) =>
  useQuery<FullEventPledges[]>({
    queryKey: eventKeys.eventBringPledges(eventId),
    queryFn: () => EventRepository.fetchBringPledges(eventId),
  });

export const useAttendance = (eventId: string) =>
  useQuery({
    queryKey: eventKeys.eventAttendance(eventId),
    queryFn: () => EventRepository.fetchAttendance(eventId),
    refetchOnWindowFocus: true,
  });

export const useUpsetBringPledges = () => {
  return useMutation({
    mutationFn: async ({
      event,
      user,
      items,
    }: {
      event: string;
      user: string;
      items: {
        item_id: string;
        quantity: number;
        status: string;
      }[];
    }) => {
      await EventRepository.upsertBringPledges(event, user, items);
      return null;
    },
    onMutate: async ({ items, event, user }) => {
      await queryClient.cancelQueries({ queryKey: eventKeys.eventBringOverview(event) });
      await queryClient.cancelQueries({ queryKey: eventKeys.eventBringPledges(event) });

      const previousBringOverview = queryClient.getQueryData<Tables<'event_bring_overview'>[]>(
        eventKeys.eventBringOverview(event)
      );
      const previousFullPledges = queryClient.getQueryData<FullEventPledges[]>(eventKeys.eventBringPledges(event));

      if (previousBringOverview) {
        const updatedBringOverview = previousBringOverview.map((ev) => {
          return {
            ...ev,
            pledged_qty:
              (ev.pledged_qty ?? 0) +
              items.filter((item) => item.item_id === ev.item_id).reduce((a, b) => a + b.quantity, 0),
            remaining_qty:
              (ev.remaining_qty ?? 0) -
              items.filter((item) => item.item_id === ev.item_id).reduce((a, b) => a + b.quantity, 0),
          };
        });

        queryClient.setQueryData(eventKeys.eventBringOverview(event), updatedBringOverview);
      }
      if (previousFullPledges) {
        const updatedFullPledges = previousFullPledges.map((pledge) => {
          const changed = items.find(
            (item) => pledge.item === item.item_id && pledge.event === event && pledge.user.id === user
          );
          return changed ? { ...pledge, qty: changed.quantity, status: changed.status } : pledge;
        });
        queryClient.setQueryData(eventKeys.eventBringPledges(event), updatedFullPledges);
      }
      return { previousBringOverview, previousFullPledges };
    },
    onError: (_error, variables, context) => {
      if (context?.previousBringOverview) {
        queryClient.setQueryData(eventKeys.eventBringOverview(variables.event), context.previousBringOverview);
      }
      if (context?.previousFullPledges) {
        queryClient.setQueryData(eventKeys.eventBringPledges(variables.event), context.previousFullPledges);
      }
    },

    onSettled: (_data, _error, variables) =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: eventKeys.eventBringOverview(variables.event) }),
        queryClient.invalidateQueries({ queryKey: eventKeys.eventBringPledges(variables.event) }),
      ]),
  });
};

export const useUpdateAttendanceMutation = () => {
  return useMutation({
    // lib/queryClient registers the same mutationFn for this key, so an answer queued offline is still sent after a reload.
    mutationKey: attendanceMutationKey,
    meta: { suppressErrorToast: true },
    // Setting an answer is idempotent, so unlike other writes it may wait offline and be sent once back online.
    // One scope sends queued answers in the order they were given.
    networkMode: 'online',
    scope: { id: 'attendance' },
    mutationFn: ({ event, newState, user }: AttendanceVariables) =>
      EventRepository.updateAttendance(user.id, event.id!, newState),
    onMutate: async ({ event, newState, user }) => {
      if (!onlineManager.isOnline()) toast.info(t('events.item.answerQueuedOffline'));
      await Promise.all([
        cancelEventLists(),
        queryClient.cancelQueries({ queryKey: eventKeys.eventAttendance(event.id) }),
        queryClient.cancelQueries({ queryKey: eventKeys.event(event.id), exact: true }),
        ...(event.group?.id ? [queryClient.cancelQueries({ queryKey: trialKeys.status(event.group.id) })] : []),
      ]);

      const previousLists = snapshotEventLists();
      const previousAttendance = queryClient.getQueryData<FullAttendance[]>(eventKeys.eventAttendance(event.id));
      const previousEvent = queryClient.getQueryData<EventsUserView | null>(eventKeys.event(event.id));

      updateEventEverywhere(event.id, (ev) => ({ ...ev, user_state: newState }));

      // A trial member sees "Noch x von y Probetrainings" on the home page change right away.
      const trialStatusKey = event.group?.id ? trialKeys.status(event.group.id) : null;
      const previousTrialStatus = trialStatusKey
        ? queryClient.getQueryData<TrialStatus | null>(trialStatusKey)
        : undefined;
      const trialDelta = trialUsageDelta(event, newState);
      if (trialStatusKey && previousTrialStatus && trialDelta !== 0) {
        queryClient.setQueryData(trialStatusKey, applyTrialUsage(previousTrialStatus, trialDelta));
      }

      if (previousAttendance) {
        const now = formatDateToDatabase(new Date());
        const exists = previousAttendance.some(
          (attendee) => attendee.event === event.id && attendee.user.id === user.id
        );
        const updatedAttendance = (
          exists
            ? previousAttendance.map((attendee) =>
                attendee.event === event.id && attendee.user.id === user.id
                  ? { ...attendee, lastUpdate: now, state: newState }
                  : attendee
              )
            : [...previousAttendance, { event: event.id, lastUpdate: now, state: newState, user }]
        ) as FullAttendance[];
        queryClient.setQueryData(eventKeys.eventAttendance(event.id), updatedAttendance);
      }

      return { previousLists, previousAttendance, previousEvent, previousTrialStatus, event };
    },
    onError: (error, variables, context) => {
      // A trial member's limit or a closed event is a rule, not a bug: explain it, don't report it.
      const trialError = trialAttendanceError(error);
      if (trialError) toast.error(trialError);
      if (!context) return;
      restoreEventLists(context.previousLists);
      if (context.previousEvent !== undefined) {
        queryClient.setQueryData(eventKeys.event(variables.event.id), context.previousEvent);
      }
      if (context.previousAttendance) {
        queryClient.setQueryData(eventKeys.eventAttendance(variables.event.id!), context.previousAttendance);
      }
      if (context.previousTrialStatus && variables.event.group?.id) {
        queryClient.setQueryData(trialKeys.status(variables.event.group.id), context.previousTrialStatus);
      }
    },

    onSettled: (_data, _error, variables) =>
      Promise.all([
        invalidateEventLists(),
        // Prefix match: refreshes the event itself and its attendance.
        queryClient.invalidateQueries({ queryKey: eventKeys.event(variables.event.id) }),
        // The server's count of used trial trainings (also after a refused sign-up).
        ...(variables.event.group?.id
          ? [queryClient.invalidateQueries({ queryKey: trialKeys.status(variables.event.group.id) })]
          : []),
      ]),
  });
};

export const useAddCommentMutation = (user: User) => {
  return useMutation({
    meta: { suppressErrorToast: true },
    mutationFn: async ({
      event,
      comment,
      reply_to,
      photos,
    }: {
      event: EventsUserView;
      comment: string;
      reply_to: FullComment | null;
      photos: File[];
    }) => {
      const paths = await Promise.all(
        photos.map(async (photo) => EventChatRepository.uploadPhoto(event.id, await compressImage(photo)))
      );
      try {
        return await EventRepository.insertComment(user, event.id, comment, reply_to?.id ?? null, paths);
      } catch (error) {
        await EventChatRepository.removePhotos(paths);
        throw error;
      }
    },
    // The text shows at once; photos follow when they are uploaded.
    onMutate: async ({ event, comment, reply_to }) => {
      await queryClient.cancelQueries({ queryKey: eventKeys.eventComments(event.id) });

      const previousComments = queryClient.getQueryData<FullComment[]>(eventKeys.eventComments(event.id));

      if (previousComments && comment) {
        const newComment = {
          comment,
          user,
          userId: user.id,
          displayName: user.displayName,
          edited: false,
          event: event.id,
          pending: true,
          last_update: formatDateToDatabase(new Date()),
          created_at: formatDateToDatabase(new Date()),
          replies: [],
        };
        const updatedComments = (
          reply_to
            ? previousComments.map((comment) =>
                comment.id === reply_to.id
                  ? { ...comment, replies: [...comment.replies, { ...newComment, reply_to: reply_to.id }] }
                  : comment
              )
            : [...previousComments, { ...newComment, reply_to: null }]
        ) as FullComment[];

        queryClient.setQueryData(eventKeys.eventComments(event.id), updatedComments);
      }

      return { previousComments, eventId: event.id };
    },
    onError: (_error, _variables, context) => {
      if (context?.previousComments) {
        queryClient.setQueryData(eventKeys.eventComments(context.eventId), context.previousComments);
      }
    },

    onSettled: (_data, _error, variables) =>
      queryClient.invalidateQueries({ queryKey: eventKeys.eventComments(variables.event.id) }),
  });
};

export const useCancelTrainingMutation = () => {
  return useMutation({
    meta: { suppressErrorToast: true },
    mutationFn: ({ event, isCancelled }: { event: EventsUserView; isCancelled: boolean }) => {
      return EventRepository.updateCancellationForEvent(event.id, isCancelled);
    },
    onMutate: async ({ event, isCancelled }) => {
      await Promise.all([
        cancelEventLists(),
        queryClient.cancelQueries({ queryKey: eventKeys.event(event.id), exact: true }),
      ]);

      const previousLists = snapshotEventLists();
      const previousEvent = queryClient.getQueryData<EventsUserView | null>(eventKeys.event(event.id));

      updateEventEverywhere(event.id, (ev) => ({ ...ev, isCancelled }));

      return { previousLists, previousEvent, event };
    },
    onError: (_error, _variables, context) => {
      if (!context) return;
      restoreEventLists(context.previousLists);
      if (context.previousEvent !== undefined) {
        queryClient.setQueryData(eventKeys.event(context.event.id), context.previousEvent);
      }
    },

    onSettled: () => invalidateEvents(),
  });
};

export const useDeleteTrainingMutation = () => {
  return useMutation({
    meta: { suppressErrorToast: true },
    mutationFn: async ({ event, type }: { event: EventsUserView; type: DeleteEventType; currentUser: User }) => {
      if (type === 'This Event') {
        await EventRepository.deleteEvent(event.id);
      } else {
        // End the series going forward; the expander prunes (or cancels, if attended) the
        // now-removed future occurrences so they are not regenerated.
        await EventRepository.endSeriesByKey(event.key, event.startingDateTime);
      }
    },
    onMutate: async ({ event, type }) => {
      await cancelEventLists();

      const previousLists = snapshotEventLists();

      const isDeleted = (x: EventsUserView) =>
        type === 'This Event'
          ? x.id === event.id
          : x.key === event.key && !isBefore(x.startingDateTime, event.startingDateTime);

      updateEventLists((events) => events.filter((event) => !isDeleted(event)));

      return { previousLists, event };
    },
    onError: (_error, _variables, context) => {
      if (context) restoreEventLists(context.previousLists);
    },

    onSettled: (_data, error, variables) =>
      // Don't refetch the deleted event's detail queries (they would 404 while the page is still mounted).
      invalidateEvents(error ? undefined : variables.event.id),
  });
};

export const useInsertEventMutation = () => {
  return useMutation({
    meta: { suppressErrorToast: true },
    mutationFn: async ({
      event,
      items,
    }: {
      event: TablesInsert<'events'>;
      items: { name: string; required_qty: number; unit: string; notes: string | null; sort_order: number }[];
      currentUser: User;
    }) => {
      return EventRepository.insertEventWithBringItems(event, items);
    },
    // No optimistic insert: the server assigns the id and decides visibility (RLS), so wait for the
    // refetch instead of showing (and persisting) a placeholder that may disappear later.
    onSettled: () => invalidateEvents(),
  });
};

export type EventUpdateItems = Array<{
  id?: string | null;
  name: string;
  required_qty: number | null;
  unit: string;
  notes: string | null;
  sort_order: number;
}>;

export const useUpdateSingleMutation = () => {
  return useMutation({
    meta: { suppressErrorToast: true },
    mutationFn: async ({
      eventChanges,
      id,
      items,
    }: {
      id: string;
      eventChanges: TablesUpdate<'events'>;
      currentUser: User;
      items?: EventUpdateItems;
    }) => {
      const result = await EventRepository.updateSingleEvent(id, eventChanges);
      if (items !== undefined) {
        await EventRepository.syncEventBringItems(id, items);
      }
      return result;
    },
    onMutate: async ({ eventChanges, id }) => {
      await Promise.all([
        cancelEventLists(),
        queryClient.cancelQueries({ queryKey: eventKeys.event(id), exact: true }),
      ]);

      const previousLists = snapshotEventLists();
      const previousEvent = queryClient.getQueryData<EventsUserView | null>(eventKeys.event(id));

      const optimistic = toOptimisticChanges(eventChanges);
      updateEventEverywhere(id, (ev) => ({ ...ev, ...optimistic }));

      return { previousLists, previousEvent };
    },
    onError: (_err, _vars, context) => {
      if (!context) return;
      restoreEventLists(context.previousLists);
      if (context.previousEvent !== undefined) {
        queryClient.setQueryData(eventKeys.event(_vars.id), context.previousEvent);
      }
    },
    onSettled: () => invalidateEvents(),
  });
};

export const useUpdateRecurrenceMutation = () => {
  return useMutation({
    meta: { suppressErrorToast: true },
    mutationFn: async ({
      eventChanges,
      key,
      originalStartingDateTime,
      items,
    }: {
      key: string;
      /** Start of the edited occurrence *before* the change; anchors "this and following events". */
      originalStartingDateTime: string;
      eventChanges: TablesUpdate<'events'>;
      currentUser: User;
      items?: EventUpdateItems;
    }) => {
      const results = await EventRepository.updateEventAndAllRecurrences(eventChanges, key, originalStartingDateTime);
      if (items !== undefined) {
        const itemsWithoutIds = items.map(({ name, required_qty, unit, notes, sort_order }) => ({
          name,
          required_qty,
          unit,
          notes,
          sort_order,
        }));
        await Promise.all(results.map(({ id }) => EventRepository.syncEventBringItems(id, itemsWithoutIds)));
      }
      return results;
    },
    onMutate: async ({ eventChanges, key, originalStartingDateTime }) => {
      await cancelEventLists();

      const previousLists = snapshotEventLists();

      // Dates are shifted per occurrence on the server, so only apply non-date fields optimistically.
      const optimistic = toOptimisticChanges(eventChanges, { includeDates: false });
      updateEventLists((events) =>
        events.map((event) =>
          event.key === key && !isBefore(event.startingDateTime, originalStartingDateTime)
            ? { ...event, ...optimistic }
            : event
        )
      );

      return { previousLists };
    },
    onError: (_err, _vars, context) => {
      if (context) restoreEventLists(context.previousLists);
    },
    onSettled: () => invalidateEvents(),
  });
};

/** The user's own visited trainings, one row per year and one for all years (year null). */
export const useMyTrainingStats = () =>
  useQuery({
    queryKey: eventKeys.myStats(),
    queryFn: () => EventRepository.fetchMyTrainingStats(),
    meta: { suppressErrorToast: true },
  });
