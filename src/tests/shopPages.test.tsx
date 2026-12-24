import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { toast } from 'sonner';
import { beforeEach, describe, expect, test, vi } from 'vitest';

const { shop, writes, dialogs } = vi.hoisted(() => ({
  shop: { groups: [] as unknown[], items: [] as unknown[], orders: [] as unknown[], rounds: [] as unknown[] },
  writes: {
    place: vi.fn(),
    submit: vi.fn(),
    cancel: vi.fn(),
    setStatus: vi.fn(),
    updateRound: vi.fn(),
    deleteRound: vi.fn(),
  },
  dialogs: { open: vi.fn(), confirm: vi.fn() },
}));

vi.mock('@/lib/supabase', async () => (await import('./helpers/supabaseMock')).supabaseModule);
vi.mock('@sentry/react', () => ({ captureException: vi.fn(), withProfiler: (component: unknown) => component }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock('@/contexts/DialogsProvider', () => ({ useDialogs: () => dialogs }));
vi.mock('@/features/auth/GrantsContext', () => ({ useGrants: () => ({ user: { id: 'me' } }) }));
vi.mock('@/components/ui/appbar', () => ({
  AppBar: ({ title, actions }: { title?: string; actions?: React.ReactNode }) => (
    <header>
      {title}
      {actions}
    </header>
  ),
}));
vi.mock('@/components/PullToRefresh', () => ({
  PullToRefresh: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));
vi.mock('@/tanstack/shop', async (importOriginal) => {
  const query = (data: unknown) => ({ data, isLoading: false, error: null, refetch: vi.fn() });
  // Every write succeeds; `mutate` and `mutateAsync` share one spy.
  const mutation = (write: (variables: unknown) => unknown) => ({
    isPending: false,
    mutate: (variables: unknown, options?: { onSuccess?: (result: unknown) => void }) =>
      options?.onSuccess?.(write(variables)),
    mutateAsync: async (variables: unknown) => write(variables),
  });
  const { isOrderOpen, orderTotalCents } = await importOriginal<typeof import('@/tanstack/shop')>();
  return {
    isOrderOpen,
    orderTotalCents,
    useShopGroups: () => query(shop.groups),
    useShopItems: () => query(shop.items),
    useShopOrders: () => query(shop.orders),
    useShopRounds: () => query(shop.rounds),
    usePlaceShopOrder: () => mutation(writes.place),
    useSubmitRoundOrder: () => mutation(writes.submit),
    useCancelShopOrder: () => mutation(writes.cancel),
    useSetShopOrderStatus: () => mutation(writes.setStatus),
    useUpdateShopRound: () => mutation(writes.updateRound),
    useDeleteShopRound: () => mutation(writes.deleteRound),
  };
});

import ShopItemPage from '@/features/shop/ShopItemPage';
import ShopManagePage from '@/features/shop/ShopManagePage';
import ShopOrderPage from '@/features/shop/ShopOrderPage';
import ShopPage from '@/features/shop/ShopPage';
import ShopRoundManagePage from '@/features/shop/ShopRoundManagePage';
import ShopRoundPage from '@/features/shop/ShopRoundPage';

const openPage = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/shop" element={<ShopPage />} />
        <Route path="/shop/items/:itemId" element={<ShopItemPage />} />
        <Route path="/shop/rounds/:roundId" element={<ShopRoundPage />} />
        <Route path="/shop/orders" element={<p>Bestellliste</p>} />
        <Route path="/shop/orders/:orderId" element={<ShopOrderPage />} />
        <Route path="/shop/manage" element={<ShopManagePage />} />
        <Route path="/shop/manage/rounds/:roundId" element={<ShopRoundManagePage />} />
      </Routes>
    </MemoryRouter>
  );

const LONG_AGO = '2020-01-01T12:00:00Z';
const FAR_AHEAD = '2100-01-01T12:00:00Z';

const variant = (id: string, value1: string, stock: number, priceCents: number | null = null) => ({
  id,
  value1,
  value2: '',
  stock,
  price_cents: priceCents,
  position: 0,
});
const item = (id: string, name: string, rest = {}) => ({
  id,
  name,
  group: 'club',
  description: '',
  price_cents: 3500,
  axis1: 'Größe',
  axis2: null,
  size_chart_path: null,
  archived_at: null,
  round: null,
  images: [],
  fields: [],
  variants: [variant(`${id}-m`, 'M', 5), variant(`${id}-l`, 'L', 0)],
  ...rest,
});
const line = (itemId: string, name: string, quantity = 1) => ({
  id: `line-${itemId}`,
  item: itemId,
  variant: `${itemId}-m`,
  item_name: name,
  variant_label: 'M',
  quantity,
  unit_price_cents: 3500,
  fields: [],
});
const order = (id: string, buyer: string, rest = {}) => ({
  id,
  group: 'club',
  user: buyer,
  created_at: LONG_AGO,
  paid_at: null,
  handed_out_at: null,
  cancelled_at: null,
  round: null,
  lines: [line('shirt', 'Trikot')],
  buyer: { displayName: buyer, avatarUrl: null },
  ...rest,
});
const round = (id: string, rest = {}) => ({
  id,
  group: 'club',
  name: `Runde ${id}`,
  closes_at: FAR_AHEAD,
  opened_at: LONG_AGO,
  closed_at: null,
  arrived_at: null,
  created_at: LONG_AGO,
  ...rest,
});

const click = (name: string | RegExp) => userEvent.click(screen.getByRole('button', { name }));

beforeEach(() => {
  vi.clearAllMocks();
  dialogs.confirm.mockResolvedValue(true);
  shop.groups = [{ group: 'club', name: 'Verein', color: '#123456', can_manage: true }];
  shop.items = [];
  shop.orders = [];
  shop.rounds = [];
});

describe('managing the shop', () => {
  test('orders of a group order only wait for handing out once the goods are in', async () => {
    shop.rounds = [round('unterwegs', { closed_at: LONG_AGO }), round('da', { arrived_at: LONG_AGO })];
    shop.orders = [
      order('1', 'Lager'),
      order('2', 'Wartet', { round: 'unterwegs', paid_at: LONG_AGO }),
      order('3', 'Angekommen', { round: 'da', paid_at: LONG_AGO }),
      order('4', 'Fertig', { paid_at: LONG_AGO, handed_out_at: LONG_AGO }),
      order('5', 'Storno', { cancelled_at: LONG_AGO }),
    ];
    openPage('/shop/manage');
    const buyers = () => screen.queryAllByText(/^(Lager|Wartet|Angekommen|Fertig|Storno)$/).map((x) => x.textContent);

    expect(buyers()).toEqual(['Lager']);
    await userEvent.click(screen.getByRole('radio', { name: /^Zum Ausgeben/ }));
    expect(buyers()).toEqual(['Lager', 'Angekommen']);
    await userEvent.click(screen.getByRole('radio', { name: /^Erledigt/ }));
    expect(buyers()).toEqual(['Fertig', 'Storno']);
    // Rounds that have arrived are done and leave the list on top.
    expect(screen.getByText('Runde unterwegs')).toBeInTheDocument();
    expect(screen.queryByText('Runde da')).toBeNull();
  });

  test('the item list warns about empty stock', async () => {
    shop.items = [
      item('some', 'Halb leer'),
      item('none', 'Ganz leer', { variants: [variant('n', '', 0)] }),
      item('old', 'Altes Trikot', { archived_at: LONG_AGO }),
    ];
    openPage('/shop/manage');
    await userEvent.click(screen.getByRole('radio', { name: /^Artikel/ }));

    expect(screen.getAllByText('1 Variante leer')).toHaveLength(1);
    expect(screen.getAllByText('Ausverkauft')).toHaveLength(1);
    expect(screen.getByText('Archiv')).toBeInTheDocument();
  });

  test('people who manage no shop are told so', () => {
    shop.groups = [{ group: 'club', name: 'Verein', color: '#123456', can_manage: false }];
    openPage('/shop/manage');

    expect(screen.getByText('Kein Zugriff')).toBeInTheDocument();
  });
});

describe('managing a group order', () => {
  test.each([
    ['draft', { opened_at: null }, 'Sammelbestellung öffnen', 'opened_at'],
    ['open', {}, 'Jetzt schließen', 'closed_at'],
    ['closed', { closed_at: LONG_AGO }, 'Ware ist da', 'arrived_at'],
  ])('%s: the next step asks first and is then saved', async (_state, changes, button, savedColumn) => {
    shop.rounds = [round('r', changes)];
    shop.items = [item('shirt', 'Trikot', { round: 'r' })];
    openPage('/shop/manage/rounds/r');
    await click(button);

    expect(dialogs.confirm).toHaveBeenCalledTimes(1);
    expect(writes.updateRound).toHaveBeenCalledWith({ id: 'r', [savedColumn]: expect.any(String) });
  });

  test('a draft without items cannot be opened, but deleted', async () => {
    shop.rounds = [round('r', { opened_at: null })];
    openPage('/shop/manage/rounds/r');

    expect(screen.getByRole('button', { name: 'Sammelbestellung öffnen' })).toBeDisabled();
    await click('Entwurf löschen');
    expect(writes.deleteRound).toHaveBeenCalledWith(shop.rounds[0]);
    expect(await screen.findByText('Shop verwalten')).toBeInTheDocument();
  });

  test('a draft whose deadline has passed needs a new deadline first', async () => {
    shop.rounds = [round('r', { opened_at: null, closes_at: LONG_AGO })];
    shop.items = [item('shirt', 'Trikot', { round: 'r' })];
    openPage('/shop/manage/rounds/r');
    await click('Sammelbestellung öffnen');

    expect(dialogs.open).toHaveBeenCalledTimes(1);
    expect(writes.updateRound).not.toHaveBeenCalled();
  });

  test('the overview counts pieces per variant without cancelled orders', () => {
    shop.rounds = [round('r')];
    shop.orders = [
      order('1', 'Anna', { round: 'r', lines: [line('shirt', 'Trikot', 2)] }),
      order('2', 'Ben', { round: 'r' }),
      order('3', 'Caro', { round: 'r', cancelled_at: LONG_AGO }),
    ];
    openPage('/shop/manage/rounds/r');

    const row = screen.getByText('Trikot · M').closest('li')!;
    expect(within(row).getByText('3')).toBeInTheDocument();
    expect(screen.getByText(/^3 Stück aus 2 Bestellungen · 105,00/)).toBeInTheDocument();
  });
});

describe('ordering', () => {
  test('a stock item: sold-out sizes are locked, and the order is placed', async () => {
    shop.items = [item('shirt', 'Trikot')];
    openPage('/shop/items/shirt');
    expect(screen.getByRole('radio', { name: 'L' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Variante wählen' })).toBeDisabled();

    await userEvent.click(screen.getByRole('radio', { name: 'M' }));
    await click('Anzahl +');
    await click(/^Bestellen · 70,00/);

    expect(writes.place).toHaveBeenCalledWith({ variant: 'shirt-m', quantity: 2, fields: {} });
    expect(toast.success).toHaveBeenCalledWith('Bestellt. Der Artikel ist für dich reserviert.');
  });

  test('a required field must be filled before ordering', async () => {
    const initials = {
      id: 'initials',
      label: 'Initialen',
      kind: 'code',
      required: true,
      max_length: 2,
      min_value: null,
      max_value: null,
      options: [],
      price_cents: 300,
    };
    shop.items = [item('shirt', 'Trikot', { variants: [variant('only', '', 2)], fields: [initials] })];
    openPage('/shop/items/shirt');
    expect(screen.getByText('Nur noch 2 Stück auf Lager')).toBeInTheDocument();

    await click(/^Bestellen/);
    expect(screen.getByText('Bitte ausfüllen.')).toBeInTheDocument();
    expect(writes.place).not.toHaveBeenCalled();

    await userEvent.type(screen.getByLabelText(/^Initialen/), 'kw');
    await click(/^Bestellen · 38,00/);
    expect(writes.place).toHaveBeenCalledWith({ variant: 'only', quantity: 1, fields: { initials: 'KW' } });
  });

  test('a group order: fill the cart, change it and send it', async () => {
    shop.rounds = [round('r')];
    shop.items = [item('shirt', 'Trikot', { round: 'r' })];
    openPage('/shop/rounds/r');
    expect(screen.getByRole('button', { name: /^Bestellung abschicken/ })).toBeDisabled();

    dialogs.open.mockResolvedValueOnce({ variant: 'shirt-m', quantity: 1, fields: {} });
    await click('Trikot hinzufügen');
    dialogs.open.mockResolvedValueOnce({ variant: 'shirt-m', quantity: 3, fields: {} });
    await userEvent.click(await screen.findByText('1× Trikot'));
    await click(/^Bestellung abschicken · 105,00/);

    expect(writes.submit).toHaveBeenCalledWith({
      round: 'r',
      lines: [{ variant: 'shirt-m', quantity: 3, fields: {} }],
    });
    expect(toast.success).toHaveBeenCalledWith('Bestellung abgeschickt');
  });

  // The database refuses a second order after a paid one was cancelled.
  test.each([
    ['paid', {}],
    ['paid and then cancelled', { cancelled_at: LONG_AGO }],
  ])('a group order that is %s can no longer be changed', (_case, changes) => {
    shop.rounds = [round('r')];
    shop.items = [item('shirt', 'Trikot', { round: 'r' })];
    shop.orders = [order('1', 'me', { round: 'r', paid_at: LONG_AGO, ...changes })];
    openPage('/shop/rounds/r');

    expect(screen.getByText(/ist schon bezahlt und kann nicht mehr geändert werden/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Trikot hinzufügen' })).toBeNull();
    expect(screen.queryByRole('button', { name: /^Bestellung ändern/ })).toBeNull();
  });
});

describe('one order', () => {
  test('managers tick paid and handed out', async () => {
    shop.orders = [order('1', 'Anna')];
    openPage('/shop/orders/1');
    await click('Als bezahlt markieren');
    await click('Als ausgegeben markieren');

    expect(writes.setStatus.mock.calls).toEqual([[{ order: '1', paid: true }], [{ order: '1', handedOut: true }]]);
    expect(toast.success).toHaveBeenCalledWith('Als bezahlt markiert');
  });

  test.each([
    ['an open one', {}, true],
    ['a paid one', { paid_at: LONG_AGO }, false],
    ['one of a closed group order', { round: 'r' }, false],
  ])('buyers can cancel %s: %j → %s', async (_case, changes, canCancel) => {
    shop.groups = [];
    shop.rounds = [round('r', { closed_at: LONG_AGO })];
    shop.orders = [order('1', 'me', changes)];
    openPage('/shop/orders/1');

    expect(screen.queryAllByRole('button', { name: 'Bestellung stornieren' })).toHaveLength(canCancel ? 1 : 0);
    if (!canCancel) return;
    await click('Bestellung stornieren');
    expect(writes.cancel).toHaveBeenCalledWith('1');
    expect(screen.getByText('Bestellliste')).toBeInTheDocument();
  });
});

describe('the shop', () => {
  test('shows open group orders and the items, by shop when there are several', () => {
    shop.groups = [
      { group: 'club', name: 'Verein', color: '#123456', can_manage: false },
      { group: 'team', name: 'Team', color: '#123456', can_manage: false },
    ];
    shop.rounds = [round('offen'), round('zu', { closed_at: LONG_AGO })];
    shop.items = [
      item('shirt', 'Trikot'),
      item('cap', 'Cap', { group: 'team' }),
      item('old', 'Alt', { archived_at: LONG_AGO }),
    ];
    shop.orders = [order('1', 'me', { round: 'offen' })];
    openPage('/shop');

    expect(screen.getByText('1 offene Bestellung')).toBeInTheDocument();
    expect(screen.getByText('Runde offen')).toBeInTheDocument();
    expect(screen.queryByText('Runde zu')).toBeNull();
    expect(screen.getByText('Verein')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Cap/ })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Alt/ })).toBeNull();
  });
});
