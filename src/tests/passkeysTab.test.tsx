import { QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

const { auth, confirm, toast } = vi.hoisted(() => ({
  auth: { registerPasskey: vi.fn(), passkey: { list: vi.fn(), delete: vi.fn() } },
  confirm: vi.fn(),
  toast: { success: vi.fn(), error: vi.fn() },
}));

vi.mock('@/lib/supabase', () => ({ supabase: { auth } }));
vi.mock('@sentry/react', () => ({ captureException: vi.fn() }));
vi.mock('sonner', () => ({ toast }));
vi.mock('@/contexts/DialogsProvider', () => ({ useDialogs: () => ({ confirm }) }));

import { PasskeysTab } from '@/features/profile/tabs/PasskeysTab';
import { queryClient } from '@/lib/queryClient';

const iCloud = { id: 'p1', friendly_name: 'iCloud Keychain', created_at: '2026-12-24T12:00:00Z' };

const renderTab = () =>
  render(
    <QueryClientProvider client={queryClient}>
      <PasskeysTab userId="u1" />
    </QueryClientProvider>
  );
const addPasskey = async () => userEvent.click(await screen.findByRole('button', { name: 'Passkey hinzufügen' }));

beforeEach(() => {
  vi.resetAllMocks();
  queryClient.clear();
  auth.passkey.list.mockResolvedValue({ data: [], error: null });
  vi.stubGlobal('PublicKeyCredential', class {});
});
afterEach(() => vi.unstubAllGlobals());

describe('PasskeysTab', () => {
  test('a new passkey appears in the list', async () => {
    renderTab();
    auth.registerPasskey.mockResolvedValue({ data: iCloud, error: null });
    auth.passkey.list.mockResolvedValue({ data: [iCloud], error: null });
    await addPasskey();

    expect(await screen.findByText('iCloud Keychain')).toBeInTheDocument();
    expect(screen.getByText(/noch nicht genutzt/)).toBeInTheDocument();
    expect(toast.success).toHaveBeenCalledWith('Passkey hinzugefügt');
  });

  test('cancelling the device prompt shows no message', async () => {
    auth.registerPasskey.mockResolvedValue({
      data: null,
      error: Object.assign(new Error('not allowed'), { name: 'NotAllowedError' }),
    });
    renderTab();
    await addPasskey();

    await waitFor(() => expect(screen.getByRole('button', { name: 'Passkey hinzufügen' })).toBeEnabled());
    expect(toast.success).not.toHaveBeenCalled();
    expect(toast.error).not.toHaveBeenCalled();
  });

  test('a device that already has a passkey says so, once', async () => {
    auth.registerPasskey.mockResolvedValue({
      data: null,
      error: Object.assign(new Error('registered'), { code: 'ERROR_AUTHENTICATOR_PREVIOUSLY_REGISTERED' }),
    });
    renderTab();
    await addPasskey();

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith('Auf diesem Gerät gibt es schon einen Passkey für dein Konto.')
    );
    expect(toast.error).toHaveBeenCalledTimes(1);
  });

  test('a passkey is only removed after confirming', async () => {
    auth.passkey.list.mockResolvedValue({ data: [iCloud], error: null });
    auth.passkey.delete.mockResolvedValue({ data: null, error: null });
    renderTab();
    const removeButton = await screen.findByRole('button', { name: 'iCloud Keychain entfernen' });

    confirm.mockResolvedValue(false);
    await userEvent.click(removeButton);
    expect(auth.passkey.delete).not.toHaveBeenCalled();

    confirm.mockResolvedValue(true);
    await userEvent.click(removeButton);
    await waitFor(() => expect(auth.passkey.delete).toHaveBeenCalledWith({ passkeyId: 'p1' }));
    expect(toast.success).toHaveBeenCalledWith('Passkey entfernt');
  });

  test('a browser without passkeys gets an explanation instead of the button', async () => {
    vi.unstubAllGlobals();
    renderTab();
    expect(await screen.findByText('Dieser Browser unterstützt keine Passkeys.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Passkey hinzufügen' })).toBeNull();
  });
});
