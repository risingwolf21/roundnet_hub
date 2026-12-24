import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';

const { auth } = vi.hoisted(() => ({
  auth: { setSession: vi.fn(), exchangeCodeForSession: vi.fn(), getSession: vi.fn(), updateUser: vi.fn() },
}));
vi.mock('@/lib/supabase', () => ({ supabase: { auth } }));
vi.mock('@sentry/react', () => ({ captureException: vi.fn() }));

import ResetPassword from '@/features/auth/ResetPassword';

const show = (url: string) => {
  window.history.replaceState(null, '', url);
  render(
    <MemoryRouter>
      <ResetPassword />
    </MemoryRouter>
  );
};
const newPassword = () => screen.findByLabelText('Neues Passwort');
const submit = (password: string, repeat: string) => {
  fireEvent.change(document.getElementById('password')!, { target: { value: password } });
  fireEvent.change(document.getElementById('repeat')!, { target: { value: repeat } });
  fireEvent.submit(document.querySelector('form')!);
};

beforeEach(() => {
  vi.resetAllMocks();
  auth.getSession.mockResolvedValue({ data: { session: null } });
  auth.updateUser.mockResolvedValue({ error: null });
});
afterEach(() => window.history.replaceState(null, '', '/'));

test('the tokens of the e-mail link are used once and removed from the address', async () => {
  auth.setSession.mockResolvedValue({ error: null });
  show('/auth/reset-password#access_token=a&refresh_token=r&type=recovery');
  await newPassword();
  expect(auth.setSession).toHaveBeenCalledWith({ access_token: 'a', refresh_token: 'r' });
  expect(window.location.hash).toBe('');
});

test('an expired link shows the reason and offers a new one', async () => {
  show('/auth/reset-password#error=access_denied&error_description=Link+is+expired');
  expect(await screen.findByText('Link is expired')).toBeInTheDocument();
  expect(document.querySelector('form')).toBeNull();
});

test('a link with a code works too, a refused one does not', async () => {
  auth.exchangeCodeForSession.mockResolvedValue({ error: new Error('used') });
  show('/auth/reset-password?code=c');
  await screen.findByRole('button');
  expect(auth.exchangeCodeForSession).toHaveBeenCalledWith('c');
  expect(document.querySelector('form')).toBeNull();
});

test('after a page reload the open recovery session is enough', async () => {
  auth.getSession.mockResolvedValue({ data: { session: {} } });
  show('/auth/reset-password');
  await newPassword();
  submit('kurz', 'kurz');
  submit('secret123', 'other123');
  expect(auth.updateUser).not.toHaveBeenCalled();
  submit('secret123', 'secret123');
  await vi.waitFor(() => expect(document.querySelector('form')).toBeNull());
  expect(auth.updateUser).toHaveBeenCalledWith({ password: 'secret123' });
});
