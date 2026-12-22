import { fireEvent, render, screen, within } from '@testing-library/react';
import { addDays, addHours, subDays, subHours } from 'date-fns';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import type { EventsUserView } from '@/types/supabaseTypes';

const mocks = vi.hoisted(() => ({
  myEvents: [] as unknown[],
  otherEvents: [] as unknown[],
  updateAttendance: vi.fn(),
  isWide: false,
}));

vi.mock('@sentry/react', () => ({ withProfiler: (component: unknown) => component }));
vi.mock('@/instrument', () => ({ sendMetricsToSentry: vi.fn() }));
vi.mock('@/lib/supabase', async () => (await import('./helpers/supabaseMock')).supabaseModule);
vi.mock('@/contexts/DialogsProvider', () => ({ useDialogs: () => ({ open: vi.fn() }) }));
vi.mock('@/features/auth/GrantsContext', () => ({
  useGrants: () => ({ user: { id: 'me' }, hasPerm: () => false, hasFeat: () => false }),
}));
vi.mock('@/features/events/dialogs/CreateOrUpdateEventDialog', () => ({ CreateOrUpdateEventDialog: () => null }));
vi.mock('@/components/ui/appbar', () => ({ AppBar: () => <header /> }));
vi.mock('@/components/PullToRefresh', () => ({
  PullToRefresh: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));
vi.mock('@/hooks/use-mobile', () => ({ useIsWide: () => mocks.isWide }));
vi.mock('@/tanstack/items', () => ({ useAllItems: () => ({ data: [] }) }));
vi.mock('@/tanstack/events', () => ({
  useEvents: () => ({ data: mocks.myEvents, isLoading: false, error: null, refetch: vi.fn() }),
  useOtherEvents: () => ({ data: mocks.otherEvents, isLoading: false, error: null, refetch: vi.fn() }),
  useUpdateAttendanceMutation: () => ({ mutate: mocks.updateAttendance, isPending: false, isPaused: false }),
}));

import EventList from '@/features/events/EventList';

const now = new Date();
const event = (title: string, changes: Partial<EventsUserView> = {}) =>
  ({
    id: title,
    title,
    startingDateTime: addDays(now, 3).toISOString(),
    endDateTime: addHours(addDays(now, 3), 2).toISOString(),
    answerStart: null,
    answerDeadline: null,
    isCancelled: false,
    user_state: null,
    user_group_role: 'user',
    attending_count: 0,
    maxAttendees: null,
    place: null,
    group: { id: 'g', name: 'Anfänger', color: '#2b8a6e' },
    ...changes,
  }) as unknown as EventsUserView;

const renderList = () =>
  render(
    <MemoryRouter>
      <EventList />
    </MemoryRouter>
  );

const row = (title: string) => within(screen.getByText(title).closest('[data-slot="item"]') as HTMLElement);
const openTab = (name: RegExp) => fireEvent.click(screen.getByRole('radio', { name }));

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  mocks.isWide = false;
  mocks.myEvents = [];
  mocks.otherEvents = [];
});

describe('the hint of an unanswered event', () => {
  test.each<[string, Partial<EventsUserView>, RegExp]>([
    [
      'full wins over the deadline',
      { maxAttendees: 2, attending_count: 2, answerDeadline: addDays(now, 1).toISOString() },
      /^Voll$/,
    ],
    ['answer deadline ahead', { answerDeadline: addDays(now, 2).toISOString() }, /^Antwort bis /],
    ['answers not open yet', { answerStart: addDays(now, 1).toISOString() }, /^Anmeldung ab /],
    ['deadline passed', { answerDeadline: subHours(now, 1).toISOString() }, /^Frist abgelaufen$/],
  ])('%s', (_name, changes, hint) => {
    mocks.myEvents = [event('Training', changes)];
    renderList();
    expect(row('Training').getByText(hint)).toBeInTheDocument();
  });

  test.each<[string, Partial<EventsUserView>]>([
    ['answered', { user_state: 'Attending' }],
    ['cancelled', { isCancelled: true }],
  ])('%s events have none', (_name, changes) => {
    mocks.myEvents = [event('Training', { ...changes, answerDeadline: addDays(now, 2).toISOString() })];
    renderList();
    expect(row('Training').queryByText(/Antwort bis/)).toBeNull();
  });
});

describe('the answer of an event', () => {
  test('unanswered: ✕ and ✓', () => {
    mocks.myEvents = [event('Training')];
    renderList();
    fireEvent.click(row('Training').getByRole('button', { name: 'Zusagen' }));
    expect(mocks.updateAttendance).toHaveBeenCalledWith(expect.objectContaining({ newState: 'Attending' }));
    fireEvent.click(row('Training').getByRole('button', { name: 'Absagen' }));
    expect(mocks.updateAttendance).toHaveBeenLastCalledWith(expect.objectContaining({ newState: 'Declined' }));
  });

  test.each<[EventAttendance, string]>([
    ['Attending', 'Dabei'],
    ['AttendingAsTrainer', 'Trainer'],
    ['Declined', 'Nicht dabei'],
    ['Waiting', 'Wartet'],
  ])('%s shows "%s"', (state, label) => {
    mocks.myEvents = [event('Training', { user_state: state })];
    renderList();
    expect(row('Training').getByText(label)).toBeInTheDocument();
  });

  test('wide screens show the same answer in a table', () => {
    mocks.isWide = true;
    mocks.myEvents = [event('Training', { user_state: 'Attending', maxAttendees: 10, attending_count: 4 })];
    renderList();
    const tableRow = within(screen.getByText('Training').closest('tr') as HTMLElement);
    expect(tableRow.getByText('Dabei')).toBeInTheDocument();
    expect(tableRow.getByText('4 / 10')).toBeInTheDocument();
  });
});

describe('the tabs', () => {
  test('"Offen" shows only events that need an answer', () => {
    mocks.myEvents = [event('Beantwortet', { user_state: 'Declined' }), event('Unbeantwortet')];
    renderList();
    openTab(/Offen/);
    expect(screen.getByText('Unbeantwortet')).toBeInTheDocument();
    expect(screen.queryByText('Beantwortet')).toBeNull();
  });

  test('an answer taken back again counts as open', () => {
    mocks.myEvents = [event('Training', { user_state: 'Unanswered' })];
    renderList();
    openTab(/Offen/);
    expect(row('Training').getByRole('button', { name: 'Zusagen' })).toBeInTheDocument();
  });

  test('"Andere" shows events of other groups with the group and without an answer', () => {
    mocks.otherEvents = [event('Fremdes Training')];
    renderList();
    openTab(/Andere/);
    expect(row('Fremdes Training').getByText('Anfänger')).toBeInTheDocument();
    expect(row('Fremdes Training').queryByRole('button', { name: 'Zusagen' })).toBeNull();
    expect(screen.getByText('Fremdes Training').closest('[data-slot="item"]')?.className).not.toContain('warning');
  });

  test.each([
    [/Kommend/, 'Keine Events', 'Aktuell stehen keine Termine an.'],
    [/Offen/, 'Alles beantwortet', 'Du hast alle kommenden Events beantwortet.'],
    [/Vergangen/, 'Keine Events', 'Keine Events in den letzten 8 Wochen.'],
    [/Andere/, 'Keine anderen Events', /^Hier erscheinen Events der Untergruppen/],
  ])('%s has its own empty text', (tab, title, description) => {
    renderList();
    openTab(tab);
    expect(screen.getByText(title)).toBeInTheDocument();
    expect(screen.getByText(description)).toBeInTheDocument();
  });

  test('past events show the answer as a record', () => {
    mocks.myEvents = [
      event('Altes Training', {
        startingDateTime: subDays(now, 3).toISOString(),
        endDateTime: subDays(now, 3).toISOString(),
        user_state: 'Attending',
      }),
    ];
    renderList();
    openTab(/Vergangen/);
    expect(row('Altes Training').getByText('Teilgenommen')).toBeInTheDocument();
  });
});
