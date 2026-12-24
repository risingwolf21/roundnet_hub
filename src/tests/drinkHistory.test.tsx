import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

const { mocks } = vi.hoisted(() => ({
  mocks: { open: vi.fn(), update: vi.fn(), fetchNextPage: vi.fn(), scrollToEnd: () => {} },
}));

vi.mock('@/lib/supabase', async () => (await import('./helpers/supabaseMock')).supabaseModule);
vi.mock('@/components/ui/appbar', () => ({ AppBar: () => null }));
vi.mock('@/components/PullToRefresh', () => ({
  PullToRefresh: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));
vi.mock('@/hooks/useGrants', () => ({ Has: ({ children }: { children: React.ReactNode }) => <>{children}</> }));
vi.mock('@/hooks/useCurrency', () => ({ useCurrency: () => (amount: number) => `${amount.toFixed(2)} €` }));
vi.mock('@/contexts/DialogsProvider', () => ({ useDialogs: () => ({ open: mocks.open }) }));
vi.mock('@/features/drinks/dialog/EditHistoryEntryDialog', () => ({ default: () => null }));
vi.mock('@/tanstack/drinks', () => ({ useUpdateHistoryEntryMutation: () => ({ mutate: mocks.update }) }));

import { HistoryScreen } from '@/features/drinks/HistoryScreen';

const entry = (id: string, day: string, paymentState: string | null, rest = {}) => ({
  id,
  created_at: `${day}T19:30:00`,
  count: 2,
  amount: 3,
  voucher: null,
  drink: { name: id },
  payments: paymentState && { paymentState },
  ...rest,
});

const openHistory = (entries: unknown[], rest = {}) => {
  const query = {
    data: { pages: [{ data: entries }], pageParams: [0] },
    isLoading: false,
    isError: false,
    refetch: vi.fn(),
    hasNextPage: false,
    fetchNextPage: mocks.fetchNextPage,
    isFetchingNextPage: false,
    ...rest,
  };
  const props = { user: { id: 'me' }, ...query } as unknown as React.ComponentProps<typeof HistoryScreen>;
  return render(
    <MemoryRouter>
      <HistoryScreen {...props} />
    </MemoryRouter>
  );
};
const row = (name: string) => screen.getByText(name).closest('[data-slot="item"]') as HTMLElement;

beforeEach(() => {
  vi.clearAllMocks();
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-22T21:00:00'));
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(callback: (entries: { isIntersecting: boolean }[]) => void) {
        mocks.scrollToEnd = () => callback([{ isIntersecting: true }]);
      }
      observe() {}
      disconnect() {}
    }
  );
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('HistoryScreen', () => {
  test('lists drinks by day with the sum of what costs something', () => {
    openHistory([
      entry('Spezi', '2026-12-22', 'Open'),
      entry('Wasser', '2026-12-22', 'Fulfilled', { amount: 1.5 }),
      entry('Cola', '2026-12-22', null, { voucher: 'v1' }),
      entry('Bier', '2026-12-21', 'Fulfilled'),
      entry('Tee', '2026-12-18', 'Fulfilled'),
      entry('Gelöscht', '2026-12-18', 'Open', { drink: null }),
    ]);
    const texts = ['heute', 'Spezi', 'Cola', 'gestern', 'Bier', 'Freitag, 18. Dezember 2026', 'Tee'];
    const positions = texts.map((text) => document.body.textContent!.indexOf(text));
    expect(positions).toEqual([...positions].sort((a, b) => a - b));
    expect(positions).not.toContain(-1);
    expect(screen.queryByText('Gelöscht')).not.toBeInTheDocument();
    expect(screen.getByText('Summe: 4.50 €')).toBeInTheDocument();
  });

  test('shows whether an entry is open, paid or a voucher; only open ones can be edited', async () => {
    mocks.open.mockResolvedValue({ id: 'Spezi', count: 1 });
    openHistory([
      entry('Spezi', '2026-12-22', 'Open'),
      entry('Wasser', '2026-12-22', 'Fulfilled'),
      entry('Cola', '2026-12-22', 'Open', { voucher: 'v1' }),
      entry('Tee', '2026-12-22', null),
    ]);
    expect(within(row('Spezi')).getByText('Offen')).toBeInTheDocument();
    expect(within(row('Wasser')).getByText('Bezahlt')).toBeInTheDocument();
    expect(within(row('Cola')).getByText('Gutschein')).toBeInTheDocument();
    expect(within(row('Cola')).getByText('gratis')).toBeInTheDocument();
    expect(within(row('Tee')).queryByText(/Offen|Bezahlt|Gutschein/)).not.toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /bearbeiten/i })).toHaveLength(1);

    await userEvent.click(screen.getByRole('button', { name: /bearbeiten/i }));
    expect(mocks.update.mock.calls[0][0]).toEqual({ id: 'Spezi', count: 1 });
  });

  test('reminds of unpaid drinks, but not of vouchers', () => {
    const { unmount } = openHistory([entry('Cola', '2026-12-22', 'Open', { voucher: 'v1' })]);
    expect(screen.queryByText('Unbezahlte Getränke')).not.toBeInTheDocument();
    unmount();
    openHistory([entry('Spezi', '2026-12-22', 'Open')]);
    expect(screen.getByText('Unbezahlte Getränke')).toBeInTheDocument();
  });

  test('says when nothing was booked or loading failed', () => {
    const { unmount } = openHistory([]);
    expect(screen.getByText('Noch keine Getränke')).toBeInTheDocument();
    unmount();
    openHistory([], { isError: true });
    expect(screen.getByText('Verlauf konnte nicht geladen werden')).toBeInTheDocument();
    expect(screen.queryByText('Noch keine Getränke')).not.toBeInTheDocument();
  });

  test('loads the next page at the end of the list, unless there is none', () => {
    openHistory([entry('Spezi', '2026-12-22', 'Open')], { hasNextPage: true });
    mocks.scrollToEnd();
    expect(mocks.fetchNextPage).toHaveBeenCalledTimes(1);
    openHistory([entry('Tee', '2026-12-22', 'Open')]);
    mocks.scrollToEnd();
    expect(mocks.fetchNextPage).toHaveBeenCalledTimes(1);
  });
});
