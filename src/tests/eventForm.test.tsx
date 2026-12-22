import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { EventTable } from 'types/supabase';
import { beforeEach, describe, expect, test, vi } from 'vitest';

const { insertEvent, updateSingle, updateFollowing, createSeries, updateSeries, toast, openDialog, selectGroup } =
  vi.hoisted(() => ({
    insertEvent: vi.fn(),
    updateSingle: vi.fn(),
    updateFollowing: vi.fn(),
    createSeries: vi.fn(),
    updateSeries: vi.fn(),
    toast: { error: vi.fn(), success: vi.fn() },
    openDialog: vi.fn(),
    selectGroup: vi.fn(),
  }));

vi.mock('sonner', () => ({ toast }));
vi.mock('@/lib/supabase', () => ({ supabase: {} }));
vi.mock('@/hooks/useGrants', () => ({ Has: ({ children }: { children: React.ReactNode }) => children }));
vi.mock('@/features/auth/GrantsContext', () => ({
  useGrants: () => ({ user: { id: 'me', groups: [{ id: 'group-1', user_role: 'user' }] } }),
}));
vi.mock('@/contexts/DialogsProvider', () => ({ useDialogs: () => ({ open: openDialog, selectGroup }) }));
vi.mock('@/tanstack/items', () => ({ useAllItems: () => ({ data: [] }) }));
vi.mock('@/tanstack/events', () => {
  const mutation = (mutateAsync: unknown) => () => ({ mutateAsync, isPending: false });
  return {
    useInsertEventMutation: mutation(insertEvent),
    useUpdateSingleMutation: mutation(updateSingle),
    useUpdateRecurrenceMutation: mutation(updateFollowing),
    useCreateSeriesMutation: mutation(createSeries),
    useUpdateSeriesMutation: mutation(updateSeries),
  };
});

import { CreateOrUpdateEventDialog } from '@/features/events/dialogs/CreateOrUpdateEventDialog';
import { PledgesDialog } from '@/features/events/dialogs/eventForm/PledgesDialog';
import type { CreateEventOption } from '@/features/events/types';

const GROUP = { id: 'group-1', name: 'Montagsgruppe' } as Group;

/** 1 June 2027, 18:00 to 20:00, in the time zone the test runs in. */
const at = (day: number, hours: number, minutes = 0) => new Date(2027, 5, day, hours, minutes).toISOString();
const savedEvent = (changes: Partial<EventTable> = {}) =>
  ({
    id: 'event-1',
    key: 'series-1',
    title: 'Dienstagstraining',
    description: 'Wie immer',
    group: 'group-1',
    startingDateTime: at(1, 18),
    endDateTime: at(1, 20),
    meetingDateTime: null,
    answerDeadline: null,
    answerStart: null,
    recurrence: 'Weekly',
    recurrenceEnd: null,
    place: null,
    maxAttendees: null,
    max_trial_attendees: null,
    trials_open: false,
    needs_trainer: true,
    required_items: [],
    reminder_before: null,
    items_enabled: false,
    ...changes,
  }) as EventTable;

const onClose = vi.fn();
const renderForm = (option: CreateEventOption, event?: EventTable, items: BringItems[] = []) =>
  render(
    <CreateOrUpdateEventDialog
      open
      onClose={onClose}
      payload={{ option, event, eventGroup: event ? GROUP : null, items }}
    />
  );

const save = () => userEvent.click(screen.getByRole('button', { name: /Event erstellen|Speichern/ }));
const byId = (id: string) => document.getElementById(id)!;
const type = (id: string, value: string) => fireEvent.change(byId(id), { target: { value } });
const fillNewEvent = async () => {
  type('event-title', 'Neues Training');
  type('event-description', 'Bitte Netze mitbringen');
  selectGroup.mockResolvedValue(GROUP);
  await userEvent.click(screen.getByRole('button', { name: 'Keine Gruppe gewählt' }));
};
const time = (value: string) => new Date(value).getTime();

beforeEach(() => vi.clearAllMocks());

describe('event form: checks before saving', () => {
  test('names the first problem and marks the fields only after the first try', async () => {
    renderForm('InsertEvent');
    expect(byId('event-title')).toHaveAttribute('aria-invalid', 'false');

    await save();

    expect(toast.error).toHaveBeenCalledWith('Es ist keine Gruppe für dieses Event ausgewählt!');
    expect(byId('event-title')).toHaveAttribute('aria-invalid', 'true');
    expect(byId('event-description')).toHaveAttribute('aria-invalid', 'true');
    expect(insertEvent).not.toHaveBeenCalled();
  });

  test.each<[string, Partial<EventTable>]>([
    ['Der Titel des Events muss aus mindestens 6 Zeichen bestehen', { title: 'Kurz!' }],
    ['Die Beschreibung des Events darf nicht leer sein', { description: '' }],
    ['Das Ende muss nach dem Beginn liegen', { endDateTime: at(1, 18) }],
    ['Der Anmeldezeitraum kann nicht nach dem Start des Events sein', { answerDeadline: at(1, 19) }],
    ['Die Treffpunktzeit darf nicht nach der Startzeit liegen', { meetingDateTime: at(1, 19) }],
    ['Die Anmeldung muss vor dem Start des Events beginnen', { answerStart: at(1, 18) }],
    ['Die Anmeldung muss vor der Anmeldedeadline beginnen', { answerStart: at(1, 16), answerDeadline: at(1, 15) }],
  ])('refuses: %s', async (message, changes) => {
    renderForm('UpdateSingle', savedEvent(changes));
    await save();

    expect(toast.error).toHaveBeenCalledWith(message);
    expect(updateSingle).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
  });

  test('accepts a title of 6 characters and a sign-up deadline exactly at the start', async () => {
    renderForm('UpdateSingle', savedEvent({ title: 'Sechs!', answerDeadline: at(1, 18) }));
    await save();

    expect(updateSingle).toHaveBeenCalled();
  });
});

describe('event form: dates', () => {
  test('moving the start keeps the length and moves meet-up and sign-up start along', async () => {
    renderForm('UpdateSingle', savedEvent({ meetingDateTime: at(1, 17, 45), answerStart: at(1, 10) }));
    type('event-starttime', '19');
    await save();

    const { eventChanges } = updateSingle.mock.calls[0][0];
    expect(time(eventChanges.startingDateTime)).toBe(time(at(1, 19)));
    expect(time(eventChanges.endDateTime)).toBe(time(at(1, 21)));
    expect(time(eventChanges.meetingDateTime)).toBe(time(at(1, 18, 45)));
    expect(time(eventChanges.answerStart)).toBe(time(at(1, 11)));
  });

  test('"ends on another day" adds a day and takes it away again', async () => {
    renderForm('UpdateSingle', savedEvent());
    expect(screen.getByText('Dauer: 2 h')).toBeInTheDocument();
    await userEvent.click(byId('event-multiday'));
    expect(screen.getByText('Dauer: 26 h')).toBeInTheDocument();
    await userEvent.click(byId('event-multiday'));
    expect(screen.getByText('Dauer: 2 h')).toBeInTheDocument();
  });
});

describe('event form: saving', () => {
  test('creates a single event that meets at its start', async () => {
    renderForm('InsertEvent');
    await fillNewEvent();
    await save();

    const { event, items } = insertEvent.mock.calls[0][0];
    expect(event).toMatchObject({ title: 'Neues Training', group: 'group-1', items_enabled: false });
    expect(event.meetingDateTime).toBe(event.startingDateTime);
    expect(items).toEqual([]);
    expect(toast.success).toHaveBeenCalledWith('Event wurde erstellt');
    expect(onClose).toHaveBeenCalled();
  });

  test('creates a series for a weekly event', async () => {
    renderForm('InsertEvent');
    await fillNewEvent();
    await userEvent.click(screen.getByRole('radio', { name: 'Wöchentlich' }));
    await save();

    expect(insertEvent).not.toHaveBeenCalled();
    expect(createSeries.mock.calls[0][0]).toMatchObject({
      title: 'Neues Training',
      recurrence: 'Weekly',
      rrule: expect.stringContaining('FREQ=WEEKLY;INTERVAL=1'),
      duration: '7200 seconds',
      meeting_offset: '0 seconds',
      created_by: 'me',
    });
    expect(toast.success).toHaveBeenCalledWith('Serie wurde erstellt');
  });

  test('"only this event" sends the changed fields and detaches it from its series', async () => {
    renderForm('UpdateSingle', savedEvent());
    type('event-title', 'Neuer Titel');
    await save();

    expect(updateSingle).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'event-1', eventChanges: { title: 'Neuer Titel', detached: true } })
    );
    expect(toast.success).toHaveBeenCalledWith('Event wurde gespeichert');
  });

  test('"this and all following" changes the series, with the things to bring', async () => {
    const items = [
      { id: 'a', name: 'Netz', required_qty: 2 },
      { id: 'b', name: '', required_qty: 1 },
      { id: 'c', name: 'Ball', required_qty: 0 },
    ] as BringItems[];
    renderForm('UpdateRecurrence', savedEvent(), items);
    await save();

    const { key, patch } = updateSeries.mock.calls[0][0];
    expect(key).toBe('series-1');
    expect(patch).toMatchObject({
      items_enabled: true,
      items_template: [{ name: 'Netz', required_qty: 2, unit: 'Stk.', sort_order: 0, notes: null }],
    });
    expect(toast.success).toHaveBeenCalledWith('Events wurden gespeichert');
  });

  test('a series set to "once" updates the following events, with every date once one changed', async () => {
    const event = savedEvent();
    renderForm('UpdateRecurrence', event);
    await userEvent.click(screen.getByRole('radio', { name: 'Einmalig' }));
    type('event-endtime', '21');
    await save();

    const { eventChanges, key, originalStartingDateTime } = updateFollowing.mock.calls[0][0];
    expect(key).toBe('series-1');
    expect(originalStartingDateTime).toBe(event.startingDateTime);
    expect(eventChanges).toMatchObject({ recurrence: 'None', startingDateTime: event.startingDateTime });
    expect(time(eventChanges.endDateTime)).toBe(time(at(1, 21)));
  });

  test('keeps the form open with the reason when saving fails', async () => {
    updateSingle.mockRejectedValueOnce(new Error('kaputt'));
    renderForm('UpdateSingle', savedEvent());
    await save();

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('Event konnte nicht aktualisiert werden: kaputt'));
    expect(onClose).not.toHaveBeenCalled();
  });
});

describe('event form: things to bring', () => {
  test('takes over the edited list', async () => {
    openDialog.mockResolvedValue([{ id: 'a', name: 'Kuchen', required_qty: 3 }]);
    renderForm('UpdateSingle', savedEvent());
    await userEvent.click(screen.getAllByRole('button', { name: 'Ändern' }).at(-1)!);

    expect(await screen.findByText('3x Kuchen')).toBeInTheDocument();
  });

  test('editing the list returns the changes and leaves the given items alone', () => {
    const cake = { id: 'a', name: 'Kuchen', required_qty: 3 } as BringItems;
    const closeList = vi.fn();
    render(
      <PledgesDialog
        open
        onClose={closeList}
        payload={{ bringItems: [cake], eventId: 'event-1', user: { id: 'me' } as User }}
      />
    );
    fireEvent.change(screen.getByPlaceholderText('Gegenstand'), { target: { value: 'Käsekuchen' } });
    fireEvent.change(screen.getByPlaceholderText('Anzahl'), { target: { value: '-2' } });
    fireEvent.click(screen.getByRole('button', { name: 'Hinzufügen' }));
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });

    expect(closeList).toHaveBeenCalledWith([
      expect.objectContaining({ name: 'Käsekuchen', required_qty: 0 }),
      expect.objectContaining({ name: '', required_qty: 1, event: 'event-1', created_by: 'me' }),
    ]);
    expect(cake).toEqual({ id: 'a', name: 'Kuchen', required_qty: 3 });
  });
});
