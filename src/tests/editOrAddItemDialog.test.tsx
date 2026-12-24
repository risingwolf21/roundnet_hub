import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, test, vi } from 'vitest';

const { insertItem, updateItem, selectSingleUser, warning } = vi.hoisted(() => ({
  insertItem: vi.fn(),
  updateItem: vi.fn(),
  selectSingleUser: vi.fn(),
  warning: vi.fn(),
}));
const me = { id: 'me', name: 'Max Muster' };

vi.mock('@/lib/supabase', () => ({ supabase: {} }));
vi.mock('sonner', () => ({ toast: { warning, error: vi.fn(), success: vi.fn() } }));
vi.mock('@/tanstack/items', () => ({
  useInsertItemMutation: () => ({ mutate: insertItem }),
  useUpdateItemMutation: () => ({ mutate: updateItem }),
}));
vi.mock('@/features/auth/GrantsContext', () => ({ useGrants: () => ({ user: me }) }));
vi.mock('@/contexts/DialogsProvider', () => ({ useDialogs: () => ({ selectSingleUser }) }));
vi.mock('@/components/SwipeSheet', () => ({
  SwipeSheet: ({ title, children }: { title: string; children: React.ReactNode }) => (
    <section aria-label={title}>{children}</section>
  ),
}));

import { EditOrAddItemDialog } from '@/features/keys/dialogs/EditOrAddItemDialog';

const onClose = vi.fn();
const renderDialog = (itemToEdit: ItemUpdate | null = null) =>
  render(<EditOrAddItemDialog open onClose={onClose} payload={{ itemToEdit }} />);
const typeName = (name: string) => fireEvent.change(document.getElementById('item-name')!, { target: { value: name } });
const save = () => fireEvent.click(screen.getByRole('button', { name: 'Speichern' }));

beforeEach(() => vi.clearAllMocks());

describe('EditOrAddItemDialog', () => {
  test('a name under 6 characters is not saved', () => {
    renderDialog();
    typeName('Netz');
    save();
    expect(warning).toHaveBeenCalled();
    expect(insertItem).not.toHaveBeenCalled();
  });

  test('a new item belongs to its creator unless someone else is picked', async () => {
    const anna = { id: 'anna', name: 'Anna' };
    selectSingleUser.mockResolvedValue(anna);
    renderDialog();
    typeName('Erste-Hilfe-Set');
    save();
    expect(insertItem.mock.calls[0][0]).toEqual({
      item: { name: 'Erste-Hilfe-Set', color: undefined, icon: 'package' },
      holder: me,
    });

    fireEvent.click(document.getElementById('item-holder')!);
    await screen.findByText('Anna');
    save();
    expect(insertItem.mock.calls[1][0].holder).toBe(anna);
    insertItem.mock.calls[1][1].onSuccess();
    expect(onClose).toHaveBeenCalled();
  });

  test('editing keeps the holder and an older colour that is no longer offered', () => {
    renderDialog({ id: 7, name: 'Hallenschlüssel', color: '#abcdef', icon: 'key', current_holder: 'anna' });
    expect(screen.getByRole('radio', { name: '#abcdef' })).toBeChecked();
    expect(document.getElementById('item-holder')).toBeNull();

    fireEvent.click(screen.getByRole('radio', { name: '#dc2626' }));
    save();
    expect(updateItem.mock.calls[0][0]).toEqual({
      item: { id: 7, name: 'Hallenschlüssel', color: '#dc2626', icon: 'key', current_holder: 'anna' },
    });
    expect(insertItem).not.toHaveBeenCalled();
  });
});
