import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { beforeEach, describe, expect, test, vi } from 'vitest';

const calls = vi.hoisted(() => [] as { rpc: string; params: Record<string, unknown>; enabled: boolean }[]);
const results = vi.hoisted(() => ({}) as Record<string, unknown>);
const selectGroup = vi.hoisted(() => vi.fn());

vi.mock('@/features/auth/GrantsContext', () => ({ useGrants: () => ({ user: { id: 'me' } }) }));
vi.mock('@/components/ui/appbar', () => ({ AppBar: ({ title }: { title: string }) => <header>{title}</header> }));
vi.mock('@/contexts/DialogsProvider', () => ({ useDialogs: () => ({ selectGroup }) }));
vi.mock('@/tanstack/groups', () => ({
  useGroup: (id?: string) => ({ data: id ? { id, name: 'Anfänger' } : undefined }),
}));
vi.mock('@/tanstack/admin', () => ({
  useAdminAnalytics: (rpc: string, params: Record<string, unknown>, enabled = true) => {
    calls.push({ rpc, params, enabled });
    return { data: enabled ? (results[rpc] ?? []) : [], isLoading: false, isError: false, refetch: vi.fn() };
  },
  useAnalyticsTableOptions: () => ({ data: [] }),
}));

import AdminAnalytics from '@/features/admin/AdminAnalytics';

const renderAt = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/admin/analytics" element={<AdminAnalytics />} />
        <Route path="/admin/analytics/:report" element={<AdminAnalytics />} />
      </Routes>
    </MemoryRouter>
  );

beforeEach(() => {
  calls.length = 0;
  selectGroup.mockReset();
  results.admin_analytics_trainer_ranking = [
    { user_id: 'a', user_name: 'Lena Hoffmann', trainer_count: 14, last_trained: '2026-12-03T18:00:00Z' },
    { user_id: 'b', user_name: 'Jonas Weber', trainer_count: 11, last_trained: '2026-12-01T18:00:00Z' },
  ];
  results.admin_analytics_trainings_without_trainer = 5;
  results.admin_analytics_attendance_ranking = [
    { user_name: 'Lena Hoffmann', attendance_count: 600 },
    { user_name: 'X', attendance_count: 12 },
  ];
  results.admin_analytics_drinks_ranking = [{ user_name: 'Lena Hoffmann', drinks_count: 231, total_spend: 300 }];
});

describe('AdminAnalytics', () => {
  test('overview lists every report with its total for the period', () => {
    renderAt('/admin/analytics');
    const row = (title: string) => screen.getByText(title).closest('button') as HTMLElement;
    expect(within(row('Trainereinsätze')).getByText('25')).toBeInTheDocument();
    expect(within(row('Trainingsbesuche')).getByText('612')).toBeInTheDocument();
    expect(within(row('Getränke')).getByText('231')).toBeInTheDocument();
    expect(calls.some((c) => c.rpc === 'admin_challenge_zero_points_candidates' && c.enabled)).toBe(false);
  });

  test('trainer report shows tiles and the ranking, and filters by group', () => {
    renderAt('/admin/analytics/trainers?range=30d');
    expect(screen.getByText('ohne Trainer').previousSibling).toHaveTextContent('5');
    expect(screen.getByText('Einsätze').previousSibling).toHaveTextContent('25');
    const list = screen.getByLabelText('Trainereinsätze', { selector: '[data-slot="card"]' });
    expect(within(list).getByText('Lena Hoffmann')).toBeInTheDocument();
    expect(within(list).getByText('zuletzt Do., 3. Dez.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Gruppe' })).toHaveTextContent('Alle Gruppen');
    expect(calls.at(-1)?.params).not.toHaveProperty('p_group');
  });

  test('a chosen group is sent to the report and can be cleared', () => {
    renderAt('/admin/analytics/trainers?group=g1');
    expect(screen.getByText('Anfänger')).toBeInTheDocument();
    expect(calls.filter((c) => c.rpc === 'admin_analytics_trainer_ranking').at(-1)?.params).toMatchObject({
      p_group: 'g1',
    });
    fireEvent.click(screen.getByRole('button', { name: 'Alle Gruppen' }));
    expect(calls.filter((c) => c.rpc === 'admin_analytics_trainer_ranking').at(-1)?.params).not.toHaveProperty(
      'p_group'
    );
  });

  test('custom period shows from and until', () => {
    renderAt('/admin/analytics');
    fireEvent.click(screen.getByRole('radio', { name: 'Eigener' }));
    expect(screen.getByLabelText('Von')).toBeInTheDocument();
    expect(screen.getByLabelText('Bis')).toBeInTheDocument();
  });

  test('challenge report waits for a challenge', () => {
    renderAt('/admin/analytics/inactive');
    expect(screen.getByText('Wähle eine Challenge aus')).toBeInTheDocument();
  });
});
