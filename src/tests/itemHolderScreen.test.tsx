import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, test, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  items: [] as unknown[],
  rights: [] as string[],
  openDialog: vi.fn(),
  selectUser: vi.fn(),
  handOver: vi.fn(),
  dialogs: {} as Record<string, unknown>,
}));
mocks.dialogs = { open: mocks.openDialog, selectSingleUser: mocks.selectUser };

vi.mock('@/lib/supabase', async () => (await import('./helpers/supabaseMock')).supabaseModule);
vi.mock('@sentry/react', () => ({ captureException: vi.fn() }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock('@/contexts/DialogsProvider', () => ({ useDialogs: () => mocks.dialogs }));
vi.mock('@/features/auth/GrantsContext', () => ({
  useGrants: () => ({ user: { id: 'me', name: 'Ich' }, hasPerm: (right: string) => mocks.rights.includes(right) }),
}));
vi.mock('@/components/ui/appbar', () => ({ AppBar: () => null }));
vi.mock('@/components/PullToRefresh', () => ({
  PullToRefresh: ({ children }: { children: ReactNode }) => <>{children}</>,
}));
vi.mock('@/tanstack/appConfig', () => ({ useAppConfig: () => ({ data: null }) }));
vi.mock('@/tanstack/items', () => ({
  useAllItems: () => ({ data: mocks.items, isLoading: false, error: null }),
  useHandoverKeyMutation: () => ({ mutate: mocks.handOver, isPending: false }),
}));
vi.mock('@/features/keys/dialogs/EditOrAddItemDialog', () => ({ EditOrAddItemDialog: () => null }));

import { KeyHandOverDialog } from '@/features/keys/dialogs/KeyHandOverDialog';
import ItemHolderScreen from '@/features/keys/ItemHolderScreen';

const anna = { id: 'anna', name: 'Anna', displayName: 'Anna A' };
const item = (id: number, name: string, holder: { id: string; name: string } | null) => ({
  id,
  id_uuid: `item-${id}`,
  name,
  current_holder: holder?.id ?? null,
  full_current_holder: holder,
});
const show = (url = '/keys') =>
  render(
    <MemoryRouter initialEntries={[url]}>
      <ItemHolderScreen />
    </MemoryRouter>
  );

beforeEach(() => {
  vi.clearAllMocks();
  mocks.rights = ['items.update.holder'];
  mocks.items = [item(1, 'Halle', { id: 'me', name: 'Ich' }), item(2, 'Netz', anna), item(3, 'Pumpe', null)];
  mocks.openDialog.mockResolvedValue(true);
  mocks.selectUser.mockResolvedValue(anna);
});

describe('items list', () => {
  test('taking an item asks about its holder and gives it to me', async () => {
    show();
    await act(async () => fireEvent.click(screen.getAllByRole('button', { name: 'Annehmen' })[1]));
    expect(mocks.openDialog.mock.calls[0][1]).toMatchObject({ itemHolder: { id: 2 }, selectedUser: anna });
    expect(mocks.handOver.mock.calls[0][0]).toMatchObject({ keyHolder: { id: 2 }, user: { id: 'me' } });
  });

  test('my item goes to the person I pick', async () => {
    show();
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Abgeben' })));
    expect(mocks.handOver.mock.calls[0][0]).toMatchObject({ keyHolder: { id: 1 }, user: anna });
  });

  test('nothing is saved without the confirmation', async () => {
    mocks.openDialog.mockResolvedValue(false);
    show('/keys?key=2&type=take');
    await waitFor(() => expect(mocks.openDialog).toHaveBeenCalled());
    expect(mocks.handOver).not.toHaveBeenCalled();
  });

  test('a link starts the hand-over once', async () => {
    show('/keys?key=2&type=take');
    await waitFor(() => expect(mocks.handOver).toHaveBeenCalledTimes(1));
    expect(mocks.handOver.mock.calls[0][0]).toMatchObject({ keyHolder: { id: 2 }, user: { id: 'me' } });
    expect(mocks.openDialog).toHaveBeenCalledTimes(1);
  });

  test('a link does nothing without the right to change the holder', async () => {
    mocks.rights = [];
    await act(async () => show('/keys?key=2&type=take'));
    expect(mocks.openDialog).not.toHaveBeenCalled();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });
});

describe('hand-over dialog', () => {
  test.each([
    ['taken from its holder', anna, 'confirmKeyTaken'],
    ['given to someone', { id: 'ben', name: 'Ben' }, 'confirmKeyHandover'],
    ['without a holder', null, 'confirmKeyTakenFromNull'],
  ])('asks the right question: %s', (_case, person, key) => {
    render(
      <KeyHandOverDialog
        open
        payload={{ itemHolder: item(2, 'Netz', anna) as never, selectedUser: person as never }}
        onClose={vi.fn()}
      />
    );
    const names = { confirmKeyTaken: 'Anna A', confirmKeyHandover: 'Ben', confirmKeyTakenFromNull: 'Netz' };
    expect(screen.getByRole('dialog')).toHaveTextContent(names[key as keyof typeof names]);
  });
});
