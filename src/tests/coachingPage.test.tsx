import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { addDays } from 'date-fns';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import type { EventsUserView } from '@/types/supabaseTypes';

const mutate = vi.hoisted(() => vi.fn());
const state = vi.hoisted(() => ({ events: [] as unknown[], trainers: [] as unknown[] }));

vi.mock('@sentry/react', () => ({ captureException: vi.fn(), withProfiler: (c: unknown) => c }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock('@/features/auth/GrantsContext', () => ({ useGrants: () => ({ user: { id: 'me' } }) }));
vi.mock('@/components/ui/appbar', () => ({ AppBar: () => <header /> }));
vi.mock('@/components/PullToRefresh', () => ({
  PullToRefresh: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));
vi.mock('@/hooks/use-mobile', () => ({ useIsWide: () => false }));
vi.mock('@/tanstack/items', () => ({ useAllItems: () => ({ data: [] }) }));
vi.mock('@/tanstack/events', () => ({
  useCoachingEvents: () => ({ data: state.events, isLoading: false, error: null, refetch: vi.fn() }),
  useTrainers: () => ({ data: state.trainers, refetch: vi.fn() }),
  useUpdateAttendanceMutation: () => ({ mutate, isPending: false, isPaused: false }),
}));

import CoachingPage from '@/features/coaching/CoachingPage';

const start = addDays(new Date(), 2);
const event = (id: string, title: string, extra: Partial<EventsUserView> = {}) =>
  ({
    id,
    title,
    startingDateTime: start.toISOString(),
    endDateTime: start.toISOString(),
    isCancelled: false,
    user_state: null,
    user_group_role: null,
    attending_count: 14,
    maxAttendees: 20,
    place: null,
    needs_trainer: true,
    group: { id: 'g', name: 'Gruppe A', color: '#2b8a6e' },
    ...extra,
  }) as unknown as EventsUserView;

const trainer = (eventId: string, id: string, name: string) => ({ event: eventId, user: { id, name } });

const renderPage = () =>
  render(
    <MemoryRouter>
      <CoachingPage />
    </MemoryRouter>
  );

beforeEach(() => {
  mutate.mockReset();
  state.events = [
    event('covered', 'Training Gruppe A'),
    event('open', 'Anfängertraining'),
    event('mine', 'Bundesliga Training', { user_state: 'AttendingAsTrainer' }),
    event('player', 'Offenes Training', { user_state: 'Attending' }),
  ];
  state.trainers = [trainer('covered', 'y', 'Yannic'), trainer('covered', 'l', 'Lena'), trainer('mine', 'me', 'Ich')];
});

const row = (title: string) => screen.getByText(title).closest('[data-slot="item"]') as HTMLElement;

describe('CoachingPage', () => {
  test('lists the coaches of each training, or that none is there yet', () => {
    renderPage();
    expect(within(row('Training Gruppe A')).getByText('Yannic, Lena')).toBeInTheDocument();
    expect(within(row('Anfängertraining')).getByText('Noch kein Trainer')).toBeInTheDocument();
    expect(within(row('Bundesliga Training')).getByText('Du')).toBeInTheDocument();
    expect(within(row('Bundesliga Training')).getByText('Trainer')).toBeInTheDocument();
    expect(within(row('Anfängertraining')).getByText(/14 \/ 20/)).toBeInTheDocument();
    expect(within(row('Offenes Training')).getByText('Du bist als Spieler:in dabei')).toBeInTheDocument();
  });

  test('one tap takes the training as trainer', () => {
    renderPage();
    fireEvent.click(within(row('Anfängertraining')).getByRole('button', { name: 'Als Trainer übernehmen' }));
    expect(mutate).toHaveBeenCalledWith(
      expect.objectContaining({ newState: 'AttendingAsTrainer', event: expect.objectContaining({ id: 'open' }) }),
      expect.anything()
    );
  });

  test('"Ohne Trainer" shows only trainings nobody coaches, "Meine" only the own ones', () => {
    renderPage();
    fireEvent.click(screen.getByRole('radio', { name: /Ohne Trainer/ }));
    expect(screen.getByText('Anfängertraining')).toBeInTheDocument();
    expect(screen.getByText('Offenes Training')).toBeInTheDocument();
    expect(screen.queryByText('Training Gruppe A')).not.toBeInTheDocument();
    expect(screen.queryByText('Bundesliga Training')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('radio', { name: 'Meine' }));
    expect(screen.getByText('Bundesliga Training')).toBeInTheDocument();
    expect(screen.queryByText('Anfängertraining')).not.toBeInTheDocument();
  });

  test('leaves out events that need no trainer', () => {
    state.events = [...state.events, event('party', 'Weihnachtsfeier', { needs_trainer: false })];
    renderPage();
    expect(screen.queryByText('Weihnachtsfeier')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('radio', { name: /Ohne Trainer/ }));
    expect(screen.queryByText('Weihnachtsfeier')).not.toBeInTheDocument();
  });

  test('says so when every training has a coach', () => {
    state.events = [event('covered', 'Training Gruppe A')];
    renderPage();
    fireEvent.click(screen.getByRole('radio', { name: /Ohne Trainer/ }));
    expect(screen.getByText('Alle Trainings haben einen Trainer')).toBeInTheDocument();
  });
});
