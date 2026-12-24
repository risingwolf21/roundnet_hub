import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { supabaseMock } from './helpers/supabaseMock';

vi.mock('@/lib/supabase', async () => (await import('./helpers/supabaseMock')).supabaseModule);
vi.mock('sonner', () => ({ toast: { success: vi.fn() } }));

import { EnablePushCard } from '@/features/push/EnablePushCard';
import { toast } from 'sonner';

const newSubscription = {
  endpoint: 'https://push.example/new',
  getKey: () => new Uint8Array([1, 2, 3]).buffer,
};

/** A phone on which the person has not decided yet, and what they answer when asked. */
const stubPhone = (permission: NotificationPermission, answer: NotificationPermission = 'granted') => {
  const notification = {
    permission,
    requestPermission: vi.fn(async () => (notification.permission = answer)),
  };
  vi.stubGlobal('Notification', notification);
  return notification;
};

const openHome = () =>
  render(
    <MemoryRouter initialEntries={['/home']}>
      <Routes>
        <Route path="/home" element={<EnablePushCard />} />
        <Route path="/user/notifications" element={<p>Anleitung</p>} />
      </Routes>
    </MemoryRouter>
  );
const turnOnButton = () => screen.queryByRole('button', { name: 'Benachrichtigungen einschalten' });
const blockedTitle = () => screen.queryByText('Benachrichtigungen sind blockiert');
const savedDevices = () => supabaseMock.queries.filter((query) => query.rpc === 'upsert_webpush_subscription');

beforeEach(() => {
  supabaseMock.reset();
  vi.clearAllMocks();
  supabaseMock.respond = () => ({ data: { id: 1 }, error: null });
  vi.stubEnv('VITE_VAPID_PUBLIC_KEY', 'BKey');
  const registration = {
    pushManager: { getSubscription: async () => null, subscribe: async () => newSubscription },
  };
  vi.stubGlobal('navigator', { ...navigator, serviceWorker: { ready: Promise.resolve(registration) } });
  vi.stubGlobal('PushManager', function PushManager() {});
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  localStorage.clear();
});

test('asks for the permission only after the tap, saves the device and disappears', async () => {
  const phone = stubPhone('default');
  openHome();
  expect(phone.requestPermission).not.toHaveBeenCalled();

  await userEvent.click(turnOnButton()!);
  await waitFor(() => expect(turnOnButton()).toBeNull());
  expect(savedDevices()[0].args).toMatchObject({ p_endpoint: 'https://push.example/new' });
  expect(toast.success).toHaveBeenCalledOnce();
});

test('someone who says no is left alone from then on', async () => {
  stubPhone('default', 'denied');
  const { unmount } = openHome();
  await userEvent.click(turnOnButton()!);
  await waitFor(() => expect(turnOnButton()).toBeNull());
  expect(blockedTitle()).toBeNull();
  expect(toast.success).not.toHaveBeenCalled();

  unmount();
  openHome();
  expect(blockedTitle()).toBeNull();
});

test('stays with an error when the device could not be saved', async () => {
  stubPhone('default');
  supabaseMock.respond = () => ({ data: null, error: { message: 'down' } });
  openHome();
  await userEvent.click(turnOnButton()!);
  expect(await screen.findByText(/hat nicht geklappt/)).toBeInTheDocument();
  expect(turnOnButton()).toBeEnabled();
  expect(toast.success).not.toHaveBeenCalled();
});

test('shows the way to the instructions when the device blocks notifications', async () => {
  stubPhone('denied');
  openHome();
  expect(blockedTitle()).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'So geht’s' }));
  expect(screen.getByText('Anleitung')).toBeInTheDocument();
});

test('stays hidden after it was closed', async () => {
  stubPhone('default');
  const { unmount } = openHome();
  await userEvent.click(screen.getByRole('button', { name: 'Hinweis ausblenden' }));
  expect(turnOnButton()).toBeNull();
  unmount();
  openHome();
  expect(turnOnButton()).toBeNull();
});

test.each([
  ['push is allowed already', () => stubPhone('granted')],
  [
    'the person turned push off in the profile',
    () => {
      stubPhone('default');
      localStorage.setItem('push:optedOut', '1');
    },
  ],
  // An iPhone in Safari has no Notification at all.
  ['the browser has no pushes', () => delete (window as { Notification?: unknown }).Notification],
])('is not shown when %s', (_when, prepare) => {
  prepare();
  const { container } = openHome();
  expect(container).toBeEmptyDOMElement();
});
