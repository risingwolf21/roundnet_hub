import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

const { home } = vi.hoisted(() => ({
  home: {
    events: [] as unknown[],
    eventsLoading: false,
    eventsError: null as Error | null,
    drinks: [] as unknown[],
    items: [] as unknown[],
    unread: 0,
    features: [] as string[],
    canSeeRanking: true,
    isInNoGroup: false,
    answer: vi.fn(),
    bookDrink: vi.fn(),
    refetch: vi.fn(),
  },
}));

vi.mock('@/lib/supabase', async () => (await import('./helpers/supabaseMock')).supabaseModule);
vi.mock('@sentry/react', () => ({ withProfiler: (component: unknown) => component, captureException: vi.fn() }));
vi.mock('@/features/auth/GrantsContext', () => ({
  useGrants: () => ({
    user: { id: 'me', displayName: 'Kim' },
    hasFeat: (feature: string) => home.features.includes(feature),
    hasPerm: () => true,
  }),
}));
vi.mock('@/lib/queryClient', () => ({ queryClient: {} }));
vi.mock('@/features/games/rankingAccess', () => ({ useCanSeeRanking: () => home.canSeeRanking }));
vi.mock('@/components/ui/appbar', () => ({ AppBar: () => null }));
vi.mock('@/components/PullToRefresh', () => ({
  PullToRefresh: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));
vi.mock('@/features/groups/JoinGroupFirst', () => ({
  useIsInNoGroup: () => home.isInNoGroup,
  JoinGroupFirst: () => <p>Gruppe beitreten</p>,
}));
vi.mock('@/features/trials/TrialHomeSection', () => ({ TrialHomeSection: () => null }));
vi.mock('@/features/push/EnablePushCard', () => ({ EnablePushCard: () => null }));
vi.mock('@/features/pwa/InstallAppCard', () => ({ InstallAppCard: () => null }));
vi.mock('@/features/announcements/AnnouncementHomeCard', () => ({ AnnouncementHomeCard: () => null }));
vi.mock('@/features/bundesliga/BundesligaHomeRow', () => ({ BundesligaHomeRow: () => null }));
vi.mock('@/features/events/components/EventItem', () => ({
  EventItem: ({ event, attendEvent }: { event: { title: string }; attendEvent: () => void }) => (
    <button onClick={attendEvent}>Liste: {event.title}</button>
  ),
}));
vi.mock('@/tanstack/events', () => ({
  useEvents: () => ({
    data: home.eventsError ? undefined : home.events,
    isLoading: home.eventsLoading,
    error: home.eventsError,
    refetch: home.refetch,
  }),
  useUpdateAttendanceMutation: () => ({ mutate: home.answer, isPending: false, isPaused: false }),
}));
vi.mock('@/tanstack/drinks', () => ({
  useDrinks: () => ({ data: home.drinks, isLoading: false, error: null, refetch: vi.fn() }),
  useInsertHistoryEntryMutation: () => ({ mutate: home.bookDrink, isPending: false }),
}));
vi.mock('@/tanstack/items', () => ({
  useAllItems: () => ({ data: home.items, isLoading: false, error: null, refetch: vi.fn() }),
}));
vi.mock('@/tanstack/notifications', () => ({ useUnreadNotificationCount: () => ({ data: home.unread }) }));

import HomePage from '@/features/homepage/HomePage';

const NOW = new Date('2026-12-22T10:00:00');

const event = (title: string, start: string, rest = {}) => ({
  id: title,
  title,
  startingDateTime: `${start}T18:00:00`,
  endDateTime: `${start}T20:00:00`,
  place: JSON.stringify({ name: 'Uni-Halle' }),
  group: { id: 'g', name: 'Freizeit', color: '#123456' },
  user_state: null,
  user_group_role: 'member',
  attending_count: 3,
  maxAttendees: null,
  isCancelled: false,
  answerStart: null,
  answerDeadline: null,
  ...rest,
});

const ShownPath = () => {
  const { pathname, search } = useLocation();
  return <p>{`Seite ${pathname}${search}`}</p>;
};
const openHome = () =>
  render(
    <MemoryRouter initialEntries={['/home']}>
      <Routes>
        <Route path="/home" element={<HomePage />} />
        <Route path="*" element={<ShownPath />} />
      </Routes>
    </MemoryRouter>
  );

beforeEach(() => {
  vi.clearAllMocks();
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  Object.assign(home, {
    events: [],
    eventsLoading: false,
    eventsError: null,
    drinks: [],
    items: [],
    unread: 0,
    features: ['events', 'games', 'drinks', 'items'],
    canSeeRanking: true,
    isInNoGroup: false,
  });
});
afterEach(() => vi.useRealTimers());

describe('HomePage', () => {
  test.each([
    ['07:00', 'Guten Morgen, Kim'],
    ['11:00', 'Hallo, Kim'],
    ['18:00', 'Guten Abend, Kim'],
  ])('greets by the time of day (%s)', (time, greeting) => {
    vi.setSystemTime(new Date(`2026-12-22T${time}:00`));
    openHome();
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(greeting);
    expect(screen.getByText('Dienstag, 22. Dezember')).toBeInTheDocument();
  });

  test('shows the next event that takes place, and up to five more below', () => {
    home.events = [
      event('Später', '2026-12-29'),
      event('Abgesagt', '2026-12-22', { isCancelled: true }),
      event('Vorbei', '2026-12-20'),
      event('Heute', '2026-12-22', { startingDateTime: '2026-12-22T19:00:00' }),
      ...[1, 2, 3, 4, 5].map((day) => event(`Januar ${day}`, `2027-01-0${day}`)),
    ];
    openHome();
    expect(screen.getByRole('button', { name: /^Heute/ })).toHaveTextContent('Uni-Halle');
    expect(screen.getByText('heute')).toBeInTheDocument();
    expect(screen.getAllByText(/^Liste:/).map((row) => row.textContent)).toEqual([
      'Liste: Abgesagt',
      'Liste: Später',
      'Liste: Januar 1',
      'Liste: Januar 2',
      'Liste: Januar 3',
    ]);
  });

  test('answers the next event; a trial member attends as trial', async () => {
    home.events = [event('Training', '2026-12-23', { user_group_role: 'trial' })];
    openHome();
    await userEvent.click(screen.getByRole('button', { name: 'Bin dabei' }));
    await userEvent.click(screen.getByRole('button', { name: 'Kann nicht' }));
    expect(home.answer.mock.calls.map(([answer]) => answer.newState)).toEqual(['AttendingAsTrial', 'Declined']);
  });

  test('shows the given answer, and only a badge to trainers and people waiting', () => {
    home.events = [event('Training', '2026-12-23', { user_state: 'Attending' })];
    const { unmount } = openHome();
    expect(screen.getByRole('button', { name: 'Bin dabei' })).toHaveAttribute('aria-pressed', 'true');
    unmount();

    for (const [state, badge] of [
      ['AttendingAsTrainer', 'Trainer'],
      ['RequestedAttendance', 'Wartet'],
    ]) {
      home.events = [event('Training', '2026-12-23', { user_state: state })];
      const page = openHome();
      expect(screen.queryByRole('button', { name: 'Bin dabei' })).not.toBeInTheDocument();
      expect(screen.getByText(new RegExp(badge))).toBeInTheDocument();
      page.unmount();
    }
  });

  test('before answers open both buttons are locked, after the deadline only attending is', () => {
    home.events = [event('Training', '2026-12-23', { answerStart: '2026-12-22T20:00:00' })];
    const { unmount } = openHome();
    expect(screen.getByRole('button', { name: 'Bin dabei' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Kann nicht' })).toBeDisabled();
    expect(screen.getByText(/22\.12\. 20:00/)).toBeInTheDocument();
    unmount();

    home.events = [event('Training', '2026-12-23', { answerDeadline: '2026-12-22T09:00:00' })];
    openHome();
    expect(screen.getByRole('button', { name: 'Bin dabei' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Kann nicht' })).toBeEnabled();
  });

  test('counts unanswered events of the coming week only, and unread notifications', async () => {
    home.unread = 2;
    home.events = [
      event('A', '2026-12-23'),
      event('B', '2026-12-28'),
      event('Beantwortet', '2026-12-24', { user_state: 'Declined' }),
      event('Abgesagt', '2026-12-24', { isCancelled: true }),
      event('In drei Wochen', '2027-01-12'),
    ];
    openHome();
    expect(screen.getByRole('button', { name: '2 Termine warten auf deine Antwort' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: '2 ungelesene Benachrichtigungen' }));
    expect(screen.getByText('Seite /notifications')).toBeInTheDocument();
  });

  test('a withdrawn trainer sign-up counts as unanswered, as in the events list', () => {
    home.events = [event('Training', '2026-12-23', { user_state: 'Unanswered' })];
    openHome();
    expect(screen.getByText('Antwort fehlt')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '1 Termin wartet auf deine Antwort' })).toBeInTheDocument();
  });

  test('says that no event is coming up, or that loading failed and can be retried', async () => {
    const { unmount } = openHome();
    expect(screen.getByText('Keine anstehenden Events')).toBeInTheDocument();
    unmount();
    home.eventsError = new Error('offline');
    openHome();
    await userEvent.click(within(screen.getByText('Fehler beim Laden der Events').parentElement!).getByRole('button'));
    expect(home.refetch).toHaveBeenCalled();
  });

  test('books a drink with one tap; deleted, inactive and other articles are not offered', async () => {
    const drink = (name: string, rest = {}) => ({
      id: name,
      name,
      active: true,
      deleted: false,
      type: 'Drink',
      ...rest,
    });
    home.drinks = [
      drink('Spezi'),
      drink('Alt', { deleted: true }),
      drink('Pause', { active: false }),
      drink('Riegel', { type: 'Snack' }),
    ];
    openHome();
    expect(screen.getAllByRole('button', { name: /^Bestellen:/ })).toHaveLength(1);
    await userEvent.click(screen.getByRole('button', { name: 'Bestellen: Spezi' }));
    expect(home.bookDrink.mock.calls[0][0].drinks).toEqual([expect.objectContaining({ id: 'Spezi', count: 1 })]);
  });

  test('an item leads to handing it over when I hold it, else to taking it', async () => {
    const item = (id: string, holder: string | null) => ({
      id,
      name: id,
      icon: null,
      color: '#123456',
      current_holder: holder,
      full_current_holder: holder ? { name: 'Alex' } : null,
    });
    home.items = [item('Netz', 'me'), item('Ball', 'alex')];
    openHome();
    expect(screen.getByText('Du hast diesen Gegenstand')).toBeInTheDocument();
    expect(screen.getByText('Alex')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Abgeben' }));
    expect(screen.getByText('Seite /keys?type=handover&key=Netz')).toBeInTheDocument();
  });

  test('asks to join a group only when I am in none', () => {
    const { unmount } = openHome();
    expect(screen.queryByText('Gruppe beitreten')).not.toBeInTheDocument();
    unmount();
    home.isInNoGroup = true;
    openHome();
    expect(screen.getByText('Gruppe beitreten')).toBeInTheDocument();
  });

  test('offers only the pages of my features, and the ranking only when I may see it', () => {
    const { unmount } = openHome();
    expect(screen.getByRole('button', { name: 'Rangliste' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Shop' })).not.toBeInTheDocument();
    unmount();
    home.canSeeRanking = false;
    openHome();
    expect(screen.queryByRole('button', { name: 'Rangliste' })).not.toBeInTheDocument();
  });
});
