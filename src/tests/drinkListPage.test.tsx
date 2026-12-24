import { fireEvent, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { MemoryRouter } from 'react-router';
import { beforeEach, expect, test, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ drinks: [] as unknown[], rights: [] as string[], book: vi.fn() }));
vi.mock('@/lib/supabase', async () => (await import('./helpers/supabaseMock')).supabaseModule);
vi.mock('@sentry/react', () => ({ captureException: vi.fn() }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock('@/contexts/DialogsProvider', () => ({ useDialogs: () => ({}) }));
vi.mock('@/features/auth/GrantsContext', () => ({
  useGrants: () => ({ user: { id: 'me' }, hasPerm: (right: string) => mocks.rights.includes(right) }),
}));
vi.mock('@/hooks/useGrants', () => ({
  Has: ({ perm, children }: { perm: string; children: ReactNode }) => (mocks.rights.includes(perm) ? children : null),
}));
vi.mock('@/components/ui/appbar', () => ({ AppBar: () => null }));
vi.mock('@/components/PullToRefresh', () => ({
  PullToRefresh: ({ children }: { children: ReactNode }) => <>{children}</>,
}));
vi.mock('@/tanstack/drinks', () => ({
  useDrinks: () => ({ data: mocks.drinks, isLoading: false, error: null }),
  useInsertHistoryEntryMutation: () => ({ mutate: mocks.book, isPending: false }),
  useInsertDrinkMutation: () => ({}),
  useUpdateDrinkMutation: () => ({}),
  useDeleteDrinkMutation: () => ({}),
}));

import DrinkListScreen from '@/features/drinks/DrinkListScreen';

const drink = (id: string, name: string, changes = {}) => ({
  id,
  name,
  price: 1.5,
  active: true,
  stock: 0,
  type: 'Drink',
  ...changes,
});
const show = () =>
  render(
    <MemoryRouter>
      <DrinkListScreen />
    </MemoryRouter>
  );
const add = (index = 0) => fireEvent.click(screen.getAllByRole('button', { name: 'Eins mehr' })[index]);

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  mocks.rights = ['drinks.purchase'];
  mocks.drinks = [drink('2', 'Spezi'), drink('1', 'Cola')];
});

test('adds up the chosen drinks and books them', () => {
  show();
  add(0);
  add(0);
  add(1);
  expect(screen.getByText(/4,50/)).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Buchen' }));
  expect(mocks.book.mock.calls[0][0].drinks).toEqual([
    expect.objectContaining({ name: 'Cola', count: 2 }),
    expect.objectContaining({ name: 'Spezi', count: 1 }),
  ]);
});

test('the chosen drinks stay when booking fails and go when it works', () => {
  mocks.book.mockImplementationOnce((_drinks, { onError }) => onError(new Error('offline')));
  mocks.book.mockImplementationOnce((_drinks, { onSuccess }) => onSuccess());
  show();
  add();
  fireEvent.click(screen.getByRole('button', { name: 'Buchen' }));
  expect(screen.getByRole('button', { name: 'Buchen' })).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Buchen' }));
  expect(screen.queryByRole('button', { name: 'Buchen' })).not.toBeInTheDocument();
});

test('inactive drinks come last and cannot be chosen', () => {
  mocks.drinks = [drink('1', 'Apfelsaft', { active: false }), drink('2', 'Spezi')];
  show();
  expect(screen.getAllByText(/Apfelsaft|Spezi/).map((name) => name.textContent)).toEqual(['Spezi', 'Apfelsaft']);
  expect(screen.getAllByRole('button', { name: 'Eins mehr' })).toHaveLength(1);
});

test('nothing can be chosen without the right to buy', () => {
  mocks.rights = [];
  show();
  expect(screen.queryByRole('button', { name: 'Eins mehr' })).not.toBeInTheDocument();
});
