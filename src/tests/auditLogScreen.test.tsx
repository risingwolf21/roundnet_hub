import { fireEvent, render, screen, within } from '@testing-library/react';
import React from 'react';
import { beforeEach, describe, expect, test, vi } from 'vitest';

const { lastFilter } = vi.hoisted(() => ({ lastFilter: { current: undefined as unknown } }));

vi.mock('@/lib/supabase', async () => (await import('./helpers/supabaseMock')).supabaseModule);
vi.mock('@/features/auth/GrantsContext', () => ({ useGrants: () => ({ user: null }) }));
vi.mock('@/components/ui/appbar', () => ({ AppBar: () => <header /> }));
vi.mock('@/components/PullToRefresh', () => ({
  PullToRefresh: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

const now = new Date().toISOString();
const entries = [
  {
    id: 2,
    at: now,
    actor_id: 'a1',
    actor_name: 'Lena',
    subject_id: 'u2',
    subject_name: 'Max',
    table_name: 'payments',
    op: 'UPDATE',
    changed_cols: ['paymentState'],
    old_data: { paymentState: 'Open', amountToPay: 14.5 },
    new_data: { paymentState: 'Fulfilled', amountToPay: 14.5 },
    names: {},
  },
  {
    id: 3,
    at: now,
    actor_id: 'a1',
    actor_name: 'Lena',
    subject_id: 'u2',
    subject_name: 'Max',
    table_name: 'group_user_mapping',
    op: 'UPDATE',
    changed_cols: ['role'],
    old_data: { user: 'u2', group: 'g1', role: 'user' },
    new_data: { user: 'u2', group: 'g1', role: 'admin' },
    names: { u2: 'Max', g1: 'Training Karlsruhe' },
  },
  {
    id: 1,
    at: now,
    actor_id: 'system',
    actor_name: null,
    subject_id: null,
    subject_name: null,
    table_name: 'events',
    op: 'INSERT',
    changed_cols: ['id', 'title'],
    old_data: null,
    new_data: { id: 'e1', title: 'Training' },
    names: {},
  },
];

vi.mock('@/tanstack/admin', () => ({
  useInfiniteAuditLog: (filter: unknown) => {
    lastFilter.current = filter;
    return {
      data: { pages: [{ data: entries }] },
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
      hasNextPage: false,
      fetchNextPage: vi.fn(),
      isFetchingNextPage: false,
    };
  },
}));

import AuditLogScreen from '@/features/admin/AuditLogScreen';

beforeEach(() => {
  lastFilter.current = undefined;
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      observe() {}
      disconnect() {}
      unobserve() {}
    }
  );
});

describe('AuditLogScreen', () => {
  test('lists changes as sentences and loads important ones by default', () => {
    render(<AuditLogScreen />);
    expect(screen.getByText('Lena hat eine Zahlung geändert')).toBeInTheDocument();
    expect(screen.getByText('System hat ein Event angelegt')).toBeInTheDocument();
    expect(lastFilter.current).toMatchObject({ importantOnly: true });

    fireEvent.click(screen.getByRole('radio', { name: 'Alles' }));
    expect(lastFilter.current).toMatchObject({ importantOnly: false });
  });

  test('shows names instead of ids', async () => {
    render(<AuditLogScreen />);
    const row = screen.getByText('Lena hat eine Mitgliedschaft geändert').closest('[data-slot="item"]') as HTMLElement;
    expect(within(row).getByText(/Training Karlsruhe · betrifft Max/)).toBeInTheDocument();

    fireEvent.click(screen.getByText('Lena hat eine Mitgliedschaft geändert'));
    const sheet = await screen.findByRole('dialog');
    expect(within(sheet).getByText('Training Karlsruhe')).toBeInTheDocument();
    expect(within(sheet).getByText('Rolle')).toBeInTheDocument();
    expect(within(sheet).queryByText('g1')).toBeNull();
  });

  test('search narrows the list by person or topic', () => {
    render(<AuditLogScreen />);
    fireEvent.change(screen.getByPlaceholderText('Person oder Thema suchen'), { target: { value: 'max' } });
    expect(screen.getByText('Lena hat eine Zahlung geändert')).toBeInTheDocument();
    expect(screen.queryByText('System hat ein Event angelegt')).toBeNull();
  });

  test('a change shows old and new values and filters by the person it concerns', async () => {
    render(<AuditLogScreen />);
    fireEvent.click(screen.getByText('Lena hat eine Zahlung geändert'));
    const sheet = await screen.findByRole('dialog');
    expect(within(sheet).getByText('Open')).toBeInTheDocument();
    expect(within(sheet).getByText('Fulfilled')).toBeInTheDocument();

    fireEvent.click(within(sheet).getByRole('button', { name: 'Max' }));
    expect(lastFilter.current).toMatchObject({ person: 'u2', personRole: 'subject', importantOnly: false });
    expect(screen.getByRole('radio', { name: 'Von Max' })).toBeInTheDocument();
  });
});
