import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

const { signInWithPasskey, captureException } = vi.hoisted(() => ({
  signInWithPasskey: vi.fn(),
  captureException: vi.fn(),
}));

vi.mock('@/lib/supabase', () => ({ supabase: { auth: { signInWithPasskey } } }));
vi.mock('@sentry/react', () => ({ captureException }));

import { PasskeyLogin } from '@/features/auth/PasskeyLogin';

const failWith = (error: Error) => signInWithPasskey.mockResolvedValue({ data: null, error });
const errorWithCode = (message: string, code: string) => Object.assign(new Error(message), { code });

const logIn = async () => {
  render(<PasskeyLogin />);
  fireEvent.click(screen.getByRole('button', { name: 'Mit Passkey einloggen' }));
  await waitFor(() => expect(signInWithPasskey).toHaveBeenCalled());
  await waitFor(() => expect(screen.getByRole('button')).toBeEnabled());
};

beforeEach(() => {
  signInWithPasskey.mockReset();
  captureException.mockReset();
  vi.stubGlobal('PublicKeyCredential', class {});
});
afterEach(() => vi.unstubAllGlobals());

describe('PasskeyLogin', () => {
  test('is hidden in a browser without passkeys', () => {
    vi.unstubAllGlobals();
    render(<PasskeyLogin />);
    expect(screen.queryByRole('button')).toBeNull();
  });

  test('cancelling the device prompt shows no error', async () => {
    failWith(Object.assign(new Error('not allowed'), { name: 'NotAllowedError' }));
    await logIn();

    expect(screen.queryByRole('alert')).toBeNull();
    expect(captureException).not.toHaveBeenCalled();
  });

  test('a passkey that was removed from the account says what to do and is not reported', async () => {
    failWith(errorWithCode('Credential verification failed', 'webauthn_verification_failed'));
    await logIn();

    expect(screen.getByRole('alert')).toHaveTextContent('Dieser Passkey funktioniert nicht mehr.');
    expect(captureException).not.toHaveBeenCalled();
  });

  test('an unexpected error is shown and reported', async () => {
    const error = errorWithCode('Passkeys are disabled', 'passkey_disabled');
    failWith(error);
    await logIn();

    expect(screen.getByRole('alert')).toHaveTextContent('Login fehlgeschlagen.');
    expect(captureException).toHaveBeenCalledWith(error);
  });
});
