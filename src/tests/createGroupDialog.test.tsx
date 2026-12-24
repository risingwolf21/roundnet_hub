import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, test, vi } from 'vitest';

const { create, update } = vi.hoisted(() => ({ create: vi.fn(), update: vi.fn() }));

vi.mock('@/hooks/useGrants', () => ({ Has: () => null }));
vi.mock('@/tanstack/groups', () => ({
  useCreateGroupMutation: () => ({ mutate: create, isPending: false }),
  useUpdateGroupMutation: () => ({ mutate: update, isPending: false }),
}));

import { CreateOrUpdateGroupDialog } from '@/features/groups/dialogs/CreateOrUpdateGroupDialog';
import type { UserWithGroups } from '@/types/supabaseTypes';

const renderDialog = (groups: unknown[] = []) =>
  render(
    <CreateOrUpdateGroupDialog
      open
      onClose={vi.fn()}
      payload={{ user: { id: 'me', groups } as unknown as UserWithGroups }}
    />
  );
const save = () => userEvent.click(screen.getByRole('button', { name: 'Gruppe erstellen' }));

beforeEach(() => create.mockReset());

describe('CreateOrUpdateGroupDialog', () => {
  test('shows errors at the fields and saves nothing while they are too short', async () => {
    renderDialog();
    await save();

    expect(screen.getByLabelText('Gruppen-Name')).toBeInvalid();
    expect(screen.getByText(/Beschreibung der Gruppe muss aus mindestens 6 Zeichen/)).toBeInTheDocument();
    expect(create).not.toHaveBeenCalled();
  });

  test('saves the chosen access', async () => {
    renderDialog();
    await userEvent.type(screen.getByLabelText('Gruppen-Name'), 'Montagstraining');
    await userEvent.type(screen.getByLabelText('Gruppen-Beschreibung'), 'Jeden Montag');
    expect(screen.getByRole('radio', { name: /^Auf Anfrage/ })).toBeChecked();
    await userEvent.click(screen.getByRole('radio', { name: /^Versteckt/ }));
    await save();

    expect(create.mock.calls[0][0].group).toMatchObject({ name: 'Montagstraining', access: 'hidden' });
  });

  test('names the main group for a subgroup', () => {
    renderDialog([{ id: 'p', name: 'Roundnet Club', parent_group: null }]);

    expect(screen.getByRole('radio', { name: /^Offen/ })).toHaveTextContent(
      'Alle aus „Roundnet Club“ sehen die Gruppe'
    );
    expect(screen.getByText('Wer die Gruppe sieht, sieht auch ihre Termine.')).toBeInTheDocument();
  });

  test('editing starts with the saved values and hands back the changed group', async () => {
    update.mockImplementation(({ group }, { onSuccess }) => onSuccess(group));
    const onClose = vi.fn();
    const group = { id: 'g1', name: 'Montagstraining', description: 'Jeden Montag', color: '#112233', access: 'open' };
    render(
      <CreateOrUpdateGroupDialog
        open
        onClose={onClose}
        payload={{ user: { id: 'me', groups: [] } as unknown as UserWithGroups, group: group as unknown as Group }}
      />
    );

    await userEvent.type(screen.getByLabelText('Gruppen-Name'), ' neu');
    await userEvent.click(screen.getByRole('button', { name: 'Gruppe speichern' }));

    expect(update.mock.calls[0][0].group).toEqual({ ...group, name: 'Montagstraining neu' });
    expect(onClose).toHaveBeenCalledWith({ ...group, name: 'Montagstraining neu', user_role: 'admin' });
  });
});
