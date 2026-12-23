import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { beforeEach, describe, expect, test, vi } from 'vitest';

const state = vi.hoisted(() => ({
  perms: [] as string[],
  attention: {} as Record<string, unknown>,
  events: {} as Record<string, unknown>,
  month: {} as Record<string, unknown>,
}));

vi.mock('@/features/auth/GrantsContext', () => ({
  useGrants: () => ({
    user: { id: 'me' },
    hasPerm: (perm: string) => state.perms.includes(perm),
    hasFeat: () => true,
  }),
}));
vi.mock('@/components/ui/appbar', () => ({ AppBar: ({ title }: { title: string }) => <header>{title}</header> }));
vi.mock('@/features/admin/useAdminAttention', () => ({ useAdminAttention: () => state.attention }));
vi.mock('@/tanstack/events', () => ({ useEvents: () => state.events }));
vi.mock('@/tanstack/admin', () => ({ useAdminAnalytics: () => state.month }));

import AdminDashboard from '@/features/admin/AdminDashboard';

const daysAgo = (days: number) => new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();
const training = (id: string, days: number, attending_count: number, isCancelled = false) => ({
  id,
  title: `Training ${id}`,
  startingDateTime: daysAgo(days),
  attending_count,
  maxAttendees: 20,
  isCancelled,
});

const renderDashboard = () =>
  render(
    <MemoryRouter initialEntries={['/admin']}>
      <Routes>
        <Route path="/admin" element={<AdminDashboard />} />
        <Route path="*" element={<p>other page</p>} />
      </Routes>
    </MemoryRouter>
  );

beforeEach(() => {
  state.perms = ['drinks.confirm.payments', 'groups.manage.admin', 'event.manage.attendees', 'admin.analytics.view'];
  state.attention = { isLoading: false, payments: 0, total: 0, joinRequests: 0, paymentList: [] };
  state.events = {
    data: [training('a', 1, 3, true), training('b', 2, 14), training('c', 9, 8)],
    isLoading: false,
    isError: false,
  };
  state.month = { data: [{}, {}, {}], isLoading: false, isError: false };
});

describe('AdminDashboard', () => {
  test('sums up the open payments and lists the join requests', () => {
    state.attention = {
      isLoading: false,
      payments: 2,
      total: 2,
      joinRequests: 4,
      paymentList: [{ history: [{ amount: 1.5 }, { amount: null }] }, { history: [{ amount: 2 }] }],
    };
    renderDashboard();
    expect(screen.getByText(/3\.50/)).toBeInTheDocument();
    expect(screen.getByText('Beitrittsanfragen')).toBeInTheDocument();
    expect(screen.queryByText('Alles erledigt')).not.toBeInTheDocument();
  });

  test('says so when nothing waits for the admin', () => {
    renderDashboard();
    expect(screen.getByText('Alles erledigt')).toBeInTheDocument();
  });

  test('shows the last training that took place, and opens it', () => {
    renderDashboard();
    expect(screen.queryByText('Training a')).not.toBeInTheDocument();
    fireEvent.click(screen.getByText('Training b'));
    expect(screen.getByText('other page')).toBeInTheDocument();
  });

  test('without the permissions there are no attention and insight parts', () => {
    state.perms = ['users.manage'];
    renderDashboard();
    expect(screen.queryByText('Alles erledigt')).not.toBeInTheDocument();
    expect(screen.queryByText('Training b')).not.toBeInTheDocument();
    expect(screen.getByText('Community & Sicherheit')).toBeInTheDocument();
  });

  test('failed numbers show a dash', () => {
    state.events = { data: undefined, isLoading: false, isError: true };
    renderDashboard();
    expect(screen.getAllByText('–')).toHaveLength(2);
  });
});
