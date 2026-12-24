import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import '@/translation/i18n';

const { state, openDialog } = vi.hoisted(() => ({
  state: { feats: [] as string[], trainings: undefined as unknown, matches: undefined as unknown },
  openDialog: vi.fn(),
}));

vi.mock('@/lib/supabase', () => ({ supabase: {} }));
vi.mock('@/features/auth/GrantsContext', () => ({
  useGrants: () => ({ hasFeat: (feat: string) => state.feats.includes(feat) }),
}));
vi.mock('@/contexts/DialogsProvider', () => ({ useDialogs: () => ({ open: openDialog }) }));
vi.mock('@/features/games/ReportScore', () => ({ default: () => null }));
const refetch = vi.fn();
vi.mock('@/tanstack/events', () => ({
  useMyTrainingStats: () => ({ data: state.trainings, isLoading: false, refetch }),
}));
vi.mock('@/tanstack/games', () => ({
  useMyMatchStats: () => ({ data: state.matches, isLoading: false, refetch }),
}));

import { StatsTab } from '@/features/profile/tabs/StatsTab';

const training = (year: number | null, attended: number, attended_year_before = 0) => ({
  year,
  attended,
  attended_year_before,
  month_counts: [attended, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  longest_streak_weeks: 9,
  top_title: 'Vereinstraining',
  top_count: 31,
});
const person = (name: string | null, wins: number, played: number) => ({ name, avatar_url: null, wins, played });

const renderTab = () =>
  render(
    <MemoryRouter>
      <StatsTab />
    </MemoryRouter>
  );
const pick = (period: string) => fireEvent.click(screen.getByRole('radio', { name: period }));

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-24T12:00:00Z'));
  refetch.mockReset();
  openDialog.mockReset();
  state.feats = ['events', 'games'];
  state.trainings = [training(2026, 47, 41), training(2025, 44, 50), training(2024, 50), training(null, 141)];
  state.matches = [];
});
afterEach(() => vi.useRealTimers());

describe('StatsTab', () => {
  test('opens with the running year, compared with the year before up to the same day', () => {
    renderTab();
    expect(screen.getAllByRole('radio').map((option) => option.textContent)).toEqual([
      '2026',
      '2025',
      '2024',
      'Gesamt',
    ]);
    expect(screen.getAllByText('47')).not.toHaveLength(0);
    expect(screen.getByText('besucht, 6 mehr als 2025 um diese Zeit')).toBeInTheDocument();
    expect(screen.getByText('9 Wochen')).toBeInTheDocument();
    expect(screen.getByText('am häufigsten, 31 Mal')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: /^Besuchte Trainings: Januar 47, Februar 0/ })).toBeInTheDocument();
  });

  test('compares a past year with the whole year before, and the first year with nothing', () => {
    renderTab();
    pick('2025');
    expect(screen.getByText('besucht, 6 weniger als 2024')).toBeInTheDocument();
    pick('2024');
    expect(screen.getByText('besucht')).toBeInTheDocument();
  });

  test('all years: one bar per year, oldest first', () => {
    renderTab();
    pick('Gesamt');
    expect(screen.getByText('141')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Besuchte Trainings: 2024 50, 2025 44, 2026 47' })).toBeInTheDocument();
  });

  test('shows win rate, partner and opponents', () => {
    state.matches = [
      {
        year: 2026,
        played: 34,
        wins: 21,
        best_partner: person('Tina Trainer', 8, 10),
        frequent_opponent: person('Pia Spielerin', 5, 12),
        toughest_opponent: person(null, 1, 6),
      },
    ];
    renderTab();
    expect(screen.getByText('62 %')).toBeInTheDocument();
    expect(screen.getByText('gewonnen, 21 von 34 gewerteten Spielen')).toBeInTheDocument();
    expect(screen.getByText('8 Siege in 10 Spielen')).toBeInTheDocument();
    expect(screen.getByText('Unbekannter Spieler')).toBeInTheDocument();
    expect(screen.getByText('1 Sieg in 6 Spielen')).toBeInTheDocument();
  });

  test('a year without matches offers to enter one', () => {
    renderTab();
    expect(screen.getByText('Noch keine gewerteten Spiele in 2026')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Spiel eintragen' }));
    expect(openDialog).toHaveBeenCalled();
  });

  test('without the games feature there is nothing about matches', () => {
    state.feats = ['events'];
    state.matches = undefined;
    renderTab();
    expect(screen.getAllByText('47')).not.toHaveLength(0);
    expect(screen.queryByText(/Spiele/)).not.toBeInTheDocument();
  });

  test('someone new sees the running year and what to do', () => {
    state.trainings = [];
    renderTab();
    expect(screen.getByRole('radio', { name: '2026' })).toBeChecked();
    expect(screen.getByText('Noch keine Trainings in 2026')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Zu den Trainings' })).toBeInTheDocument();
  });

  test('a failed load offers a retry', () => {
    state.trainings = undefined;
    renderTab();
    fireEvent.click(screen.getByRole('button', { name: 'Erneut versuchen' }));
    expect(refetch).toHaveBeenCalled();
  });
});
