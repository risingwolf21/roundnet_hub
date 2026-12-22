import { queryClient } from '@/lib/queryClient';
import { QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { toast } from 'sonner';
import { expect, test, vi } from 'vitest';
import ShopRoundManagePage from '../features/shop/ShopRoundManagePage';

// Uses the real queries: once the draft is deleted they reload, and the page no longer finds it.
const shop = vi.hoisted(() => ({
  rounds: [{ id: 'r1', group: 'g', name: 'Trikots', closes_at: '2099-01-01T12:00:00Z', opened_at: null }],
}));

vi.mock('@/lib/supabase', async () => (await import('./helpers/supabaseMock')).supabaseModule);
vi.mock('@/lib/queryClient', async () => ({
  queryClient: new (await import('@tanstack/react-query')).QueryClient(),
}));
vi.mock('@sentry/react', () => ({ captureException: vi.fn(), withProfiler: (component: unknown) => component }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock('@/contexts/DialogsProvider', () => ({ useDialogs: () => ({ open: vi.fn(), confirm: async () => true }) }));
vi.mock('@/features/auth/GrantsContext', () => ({ useGrants: () => ({ user: { id: 'me' }, hasFeat: () => true }) }));
vi.mock('@/components/ui/appbar', () => ({ AppBar: () => null }));
vi.mock('@/repository/ShopRepository', () => ({
  ShopRepository: {
    fetchGroups: async () => [{ group: 'g', name: 'Verein', color: '#111111', can_manage: true }],
    // Slower than the rounds, as it can happen on a real network.
    fetchItems: () => new Promise((resolve) => setTimeout(() => resolve([]), 50)),
    fetchOrders: async () => [],
    fetchRounds: async () => [...shop.rounds],
    deleteRound: async () => {
      shop.rounds = [];
    },
  },
}));

test('deleting a draft shows a message and goes back to the shop administration', async () => {
  render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={['/shop/manage/rounds/r1']}>
        <Routes>
          <Route path="/shop/manage/rounds/:roundId" element={<ShopRoundManagePage />} />
          <Route path="/shop/manage" element={<p>Shop-Verwaltung</p>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>
  );

  await userEvent.click(await screen.findByRole('button', { name: 'Entwurf löschen' }));

  expect(await screen.findByText('Shop-Verwaltung')).toBeInTheDocument();
  expect(toast.success).toHaveBeenCalledOnce();
});
