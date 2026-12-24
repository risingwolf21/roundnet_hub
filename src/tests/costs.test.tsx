import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, test, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ costs: [] as unknown[] }));
vi.mock('@/lib/supabase', async () => (await import('./helpers/supabaseMock')).supabaseModule);
vi.mock('@/contexts/DialogsProvider', () => ({ useDialogs: () => ({ open: vi.fn(), confirm: vi.fn() }) }));
vi.mock('@/features/auth/GrantsContext', () => ({ useGrants: () => ({ user: { id: 'me' } }) }));
vi.mock('@/components/ui/appbar', () => ({ AppBar: () => null }));
vi.mock('@/tanstack/tournamentCosts', () => ({
  useTournamentCosts: () => ({ data: mocks.costs, isLoading: false }),
  useAddCostMutation: () => ({}),
  useUpdateCostMutation: () => ({}),
  useDeleteCostMutation: () => ({}),
}));

import AddEditCostDialog from '@/features/costs/dialogs/AddEditCostDialog';
import TournamentCostsPage from '@/features/costs/TournamentCostsPage';
import type { TournamentCostRow } from '@/repository/TournamentCostRepository';

const cost = (changes: Partial<TournamentCostRow> = {}) =>
  ({
    id: 'k1',
    tournament: 'Köln',
    date: '2026-07-04',
    category: 'food',
    description: null,
    amount: 10,
    ...changes,
  }) as TournamentCostRow;
const save = () => screen.getByRole('button', { name: 'Speichern' });

beforeEach(() => vi.clearAllMocks());

test('the page adds up each tournament and everything', () => {
  mocks.costs = [
    cost(),
    cost({ id: 'k2', category: 'Startgeld-Kaution', amount: 2.5 }),
    cost({ id: 'k3', tournament: 'Bonn' }),
  ];
  render(
    <MemoryRouter>
      <TournamentCostsPage />
    </MemoryRouter>
  );
  expect(screen.getByText('Köln').parentElement).toHaveTextContent('12,50');
  expect(screen.getByText('Gesamt').parentElement).toHaveTextContent('22,50');
  expect(screen.getByText('Startgeld-Kaution')).toBeInTheDocument();
});

describe('cost dialog', () => {
  const onSave = vi.fn();
  const openDialog = (entry?: TournamentCostRow) =>
    render(<AddEditCostDialog open payload={{ entry, onSave }} onClose={vi.fn()} />);

  test('keeps an own category when editing', () => {
    openDialog(cost({ category: 'Kaution' }));
    expect(screen.getByDisplayValue('Kaution')).toBeInTheDocument();
    fireEvent.click(save());
    expect(onSave).toHaveBeenCalledWith({
      tournament: 'Köln',
      date: '2026-07-04',
      category: 'Kaution',
      description: null,
      amount: 10,
    });
  });

  test('needs a tournament and an amount of at least 0', () => {
    openDialog();
    fireEvent.change(screen.getByPlaceholderText('Turniername'), { target: { value: 'Köln' } });
    expect(save()).toBeDisabled();
    fireEvent.change(screen.getByPlaceholderText('0.00'), { target: { value: '-1' } });
    expect(save()).toBeDisabled();
    fireEvent.change(screen.getByPlaceholderText('0.00'), { target: { value: '3.456' } });
    fireEvent.click(save());
    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ amount: 3.46, category: 'transportation' }));
  });
});
