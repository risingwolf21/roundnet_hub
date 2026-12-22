import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import type { UserWithGroups } from '@/types/supabaseTypes';

const mocks = vi.hoisted(() => ({ save: vi.fn(), openDialog: vi.fn() }));

vi.mock('@/lib/supabase', async () => (await import('./helpers/supabaseMock')).supabaseModule);
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn() } }));
vi.mock('@/contexts/DialogsProvider', () => ({ useDialogs: () => ({ open: mocks.openDialog }) }));
vi.mock('@/tanstack/user', () => ({
  useUpdateLanguage: () => ({ mutateAsync: vi.fn(async () => {}) }),
  useUpdateUserProfile: () => ({ mutateAsync: mocks.save }),
}));

import { AccountTab } from '@/features/profile/tabs/AccountTab';
import { toast } from 'sonner';

const user = {
  id: 'anna',
  name: 'Anna Becker',
  displayName: 'Annie',
  avatarUrl: 'https://example.com/anna.png',
} as UserWithGroups;

const choosePicture = async () => {
  const input = document.querySelector('input[type=file]') as HTMLInputElement;
  fireEvent.change(input, { target: { files: [new File(['x'], 'me.png', { type: 'image/png' })] } });
  await screen.findByAltText('Vorschau des Profilbilds');
};
const save = () => fireEvent.click(screen.getByRole('button', { name: 'Änderungen Speichern' }));

beforeEach(() => {
  vi.clearAllMocks();
  mocks.openDialog.mockResolvedValue('data:image/png;base64,cropped');
});

describe('AccountTab', () => {
  test('saves the names together with a new picture', async () => {
    render(<AccountTab user={user} />);
    await choosePicture();
    fireEvent.change(screen.getByLabelText('Nachname'), { target: { value: 'Muster' } });
    save();
    await waitFor(() => expect(mocks.save).toHaveBeenCalled());
    expect(mocks.save.mock.calls[0][0]).toEqual({
      displayName: 'Annie',
      fullName: 'Anna Muster',
      croppedImage: 'data:image/png;base64,cropped',
      avatarUrl: 'https://example.com/anna.png',
    });
  });

  test('removing takes back the new picture first, then the saved one', async () => {
    render(<AccountTab user={user} />);
    await choosePicture();
    const remove = () => screen.getByRole('button', { name: 'Profilbild entfernen' });
    fireEvent.click(remove());
    expect(screen.getByRole('img', { name: 'Profilbild' })).toHaveAttribute('src', 'https://example.com/anna.png');
    fireEvent.click(remove());
    expect(screen.queryByRole('img', { name: 'Profilbild' })).not.toBeInTheDocument();
    save();
    await waitFor(() => expect(mocks.save).toHaveBeenCalled());
    expect(mocks.save.mock.calls[0][0]).toMatchObject({ croppedImage: null, avatarUrl: null });
  });

  test('a name that is too short is not saved', async () => {
    render(<AccountTab user={user} />);
    fireEvent.change(screen.getByLabelText('Anzeigename'), { target: { value: 'An' } });
    save();
    await waitFor(() => expect(toast.warning).toHaveBeenCalled());
    expect(mocks.save).not.toHaveBeenCalled();
  });
});
