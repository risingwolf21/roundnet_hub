import { useGrants } from '@/features/auth/GrantsContext';
import { errorReason } from '@/lib/userError';
import {
  useCreateSeriesMutation,
  useInsertEventMutation,
  useUpdateRecurrenceMutation,
  useUpdateSeriesMutation,
  useUpdateSingleMutation,
} from '@/tanstack/events';
import { Json, Tables, TablesInsert, TablesUpdate } from '@/types/supabase-generated.types';
import { buildRRule, intervalSecondsLiteral, type EventRecurrence } from '@/utils/rrule';
import { t } from 'i18next';
import { toast } from 'sonner';
import { EventTable } from 'types/supabase';
import { CreateEventOption, EVENT_DATE_FIELDS } from '../../types';
import { repeats } from './eventDraft';

/**
 * Saves the event form. What happens depends on `option`:
 * - InsertEvent: creates one event, or a series when it repeats.
 * - UpdateSingle: changes this event only and takes it out of its series.
 * - UpdateRecurrence: changes this and all following events of the series.
 *
 * A series is only a template. The recurrence expander (`src/lib/recurrence-expander.tsx`) creates and
 * updates its events.
 */
export const useSaveEvent = (option: CreateEventOption, originalEvent?: EventTable | null) => {
  const { user } = useGrants();
  const insertEvent = useInsertEventMutation();
  const updateSingleEvent = useUpdateSingleMutation();
  const updateFollowingEvents = useUpdateRecurrenceMutation();
  const createSeries = useCreateSeriesMutation();
  const updateSeries = useUpdateSeriesMutation();
  const mutations = [insertEvent, updateSingleEvent, updateFollowingEvents, createSeries, updateSeries];

  /** Saves and shows the result as a toast. Returns whether it worked. */
  const saveEvent = async (editedEvent: EventTable, allBringItems: BringItems[]): Promise<boolean> => {
    const bringItems = allBringItems.filter((item) => item.name && (item.required_qty ?? 0) > 0);
    const event = { ...editedEvent, items_enabled: bringItems.length > 0 };

    try {
      if (option === 'InsertEvent') await createEvent(event, bringItems);
      if (option === 'UpdateSingle') await updateOnlyThisEvent(event, bringItems);
      if (option === 'UpdateRecurrence') await updateThisAndFollowing(event, bringItems);
    } catch (error) {
      toast.error(t(FAILURE_TEXT[option], { message: errorMessage(error) }));
      return false;
    }
    toast.success(t(successText(option, event)));
    return true;
  };

  const createEvent = async (newEvent: EventTable, bringItems: BringItems[]) => {
    const event = { ...newEvent, meetingDateTime: newEvent.meetingDateTime ?? newEvent.startingDateTime };
    if (repeats(event)) {
      await createSeries.mutateAsync({ ...buildSeries(event, bringItems), created_by: user.id });
      return;
    }
    await insertEvent.mutateAsync({
      event: changedFields(event, null) as Tables<'events'>,
      currentUser: user,
      items: bringItems.map((item) => toNewBringItem(item, 0)),
    });
  };

  const updateOnlyThisEvent = async (event: EventTable, bringItems: BringItems[]) => {
    await updateSingleEvent.mutateAsync({
      // Detached, so later changes to the series leave this event alone.
      eventChanges: { ...changedFields(event, originalEvent), detached: true },
      id: event.id ?? '',
      currentUser: user,
      items: bringItems,
    });
  };

  const updateThisAndFollowing = async (event: EventTable, bringItems: BringItems[]) => {
    if (!originalEvent) throw new Error(t('events.creation.eventNotFound'));
    if (repeats(event)) {
      // The expander updates the future events in place, so given answers are kept.
      await updateSeries.mutateAsync({ key: originalEvent.key, patch: buildSeries(event, bringItems) });
      return;
    }
    // It no longer repeats, so there is no template to change: update the remaining events directly.
    await updateFollowingEvents.mutateAsync({
      eventChanges: withAllDatesIfOneChanged(changedFields(event, originalEvent), event),
      key: originalEvent.key,
      originalStartingDateTime: originalEvent.startingDateTime,
      currentUser: user,
      items: bringItems,
    });
  };

  return { saveEvent, isSaving: mutations.some((mutation) => mutation.isPending) };
};

const FAILURE_TEXT: Record<CreateEventOption, string> = {
  InsertEvent: 'events.creation.createFailed',
  UpdateSingle: 'events.creation.updateFailed',
  UpdateRecurrence: 'events.creation.updateRecurrenceFailed',
};

const successText = (option: CreateEventOption, event: EventTable) => {
  if (option === 'UpdateSingle') return 'events.creation.eventSaved';
  if (option === 'UpdateRecurrence') return 'events.creation.eventsSaved';
  return repeats(event) ? 'events.creation.seriesCreated' : 'events.creation.eventCreated';
};

// A plain Error carries the app's own translated message; anything from the backend gets a readable reason instead.
const errorMessage = (error: unknown) =>
  error instanceof Error && error.constructor === Error ? error.message : errorReason(error);

/** The fields that differ from the original event; all of them for a new event. */
const changedFields = (event: EventTable, originalEvent?: EventTable | null): TablesUpdate<'events'> =>
  Object.fromEntries(
    Object.entries(event).filter(
      ([field, value]) => JSON.stringify(value) !== JSON.stringify(originalEvent?.[field as keyof EventTable])
    )
  );

/** The following events move as a whole: once one date changed, all dates are sent. */
const withAllDatesIfOneChanged = (changes: TablesUpdate<'events'>, event: EventTable): TablesUpdate<'events'> => {
  const dateChanged = EVENT_DATE_FIELDS.some((field) => field in changes);
  if (!dateChanged) return changes;

  const dates = EVENT_DATE_FIELDS.filter((field) => event[field]).map((field) => [field, event[field]]);
  return { ...changes, ...Object.fromEntries(dates) };
};

const toNewBringItem = (item: BringItems, sortOrder: number) => ({
  name: item.name,
  unit: 'Stk.',
  required_qty: item.required_qty ?? 0,
  notes: null,
  sort_order: sortOrder,
});

/** The series template of an event. Times are stored as distances from the start. */
const buildSeries = (event: EventTable, bringItems: BringItems[]): TablesInsert<'event_series'> => {
  const start = event.startingDateTime;
  const rrule = buildRRule(event.recurrence as EventRecurrence, new Date(start));
  if (!rrule) throw new Error(t('events.creation.noRecurrenceSelected'));

  const offsetFromStart = (date: string | null) => (date ? intervalSecondsLiteral(start, date) : null);
  return {
    group: event.group,
    title: event.title ?? '',
    description: event.description ?? '',
    place: event.place ?? null,
    timezone: 'Europe/Berlin',
    rrule,
    recurrence: event.recurrence,
    until: event.recurrenceEnd ?? null,
    dtstart: start,
    duration: intervalSecondsLiteral(start, event.endDateTime),
    meeting_offset: offsetFromStart(event.meetingDateTime),
    answer_offset: offsetFromStart(event.answerDeadline),
    answer_start_offset: offsetFromStart(event.answerStart),
    max_attendees: event.maxAttendees ?? null,
    max_trial_attendees: event.max_trial_attendees ?? null,
    trials_open: event.trials_open ?? false,
    needs_trainer: event.needs_trainer ?? true,
    required_items: event.required_items ?? [],
    items_enabled: bringItems.length > 0,
    constellations_enabled: event.constellations_enabled ?? false,
    reminder_before: event.reminder_before ?? null,
    items_template: bringItems.map(toNewBringItem) as unknown as Json,
  };
};
