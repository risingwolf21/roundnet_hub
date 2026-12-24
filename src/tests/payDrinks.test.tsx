import { fireEvent, render, screen } from '@testing-library/react';
import { isValidElement, type ReactElement, type ReactNode } from 'react';
import { beforeEach, expect, test, vi } from 'vitest';

const { state, alert } = vi.hoisted(() => {
  const bank = { type: 'bank_transfer', recipient: 'Roundnet e.V.', iban: 'DE001234', bic: 'GENODE61' };
  // The payment details are read once, when the screen is loaded.
  vi.stubEnv('VITE_PAYMENT_INFO', JSON.stringify(bank));
  return { state: { history: [] as unknown[] }, alert: vi.fn() };
});
vi.mock('@/lib/supabase', () => ({ supabase: {} }));
vi.mock('@/contexts/DialogsProvider', () => ({ useDialogs: () => ({ alert }) }));
vi.mock('@/features/auth/GrantsContext', () => ({ useGrants: () => ({ user: { id: 'me' } }) }));
vi.mock('@/hooks/useCurrency', () => ({ useCurrency: () => (amount: number) => `${amount.toFixed(2)} €` }));
vi.mock('@/components/ui/appbar', () => ({ AppBar: () => null }));
vi.mock('@/components/PullToRefresh', () => ({
  PullToRefresh: ({ children }: { children: ReactNode }) => <>{children}</>,
}));
vi.mock('@/tanstack/drinks', () => ({
  usePaymentHistory: () => ({ data: state.history, isLoading: false, error: null, refetch: vi.fn() }),
}));
vi.mock('react-qr-code', () => ({ default: ({ value }: { value: string }) => <pre data-testid="qr">{value}</pre> }));

import PayDrinksScreen from '@/features/drinks/PayDrinksScreen';

const cola = { id: 'cola', name: 'Cola', price: 1.5 };
const entry = (id: string, count: number, changes = {}) => ({
  id,
  count,
  amount: count * cola.price,
  drink: cola,
  voucher: null,
  ...changes,
});

beforeEach(() => alert.mockReset());

test('adds up entries of the same drink; vouchers are listed but cost nothing', () => {
  state.history = [entry('1', 1), entry('2', 2), entry('3', 4, { voucher: 'v' })];
  render(<PayDrinksScreen />);
  expect(screen.getByText('3×')).toBeInTheDocument();
  expect(screen.getByText('4×')).toBeInTheDocument();
  expect(screen.getAllByText('4.50 €')).toHaveLength(3); // amount due, drink line, total
});

test('without open drinks there is nothing to pay', () => {
  state.history = [];
  render(<PayDrinksScreen />);
  expect(screen.queryByText('DE001234')).not.toBeInTheDocument();
  expect(screen.queryByText(/€/)).not.toBeInTheDocument();
});

test('the QR code is a GiroCode with the amount to pay', () => {
  state.history = [entry('1', 2)];
  render(<PayDrinksScreen />);
  fireEvent.click(screen.getByRole('button', { name: /QR/ }));
  const content = alert.mock.calls[0][0] as ReactElement;
  expect(isValidElement(content)).toBe(true);
  render(content);
  const lines = screen.getByTestId('qr').textContent!.split('\n');
  expect(lines.slice(0, 8)).toEqual(['BCD', '002', '1', 'INST', 'GENODE61', 'Roundnet e.V.', 'DE001234', 'EUR3.00']);
  expect(lines).toHaveLength(11);
});
