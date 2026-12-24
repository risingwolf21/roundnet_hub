import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import type { UserWithGroups } from '@/types/supabaseTypes';
import { NotificationsTab } from '@/features/profile/tabs/NotificationsTab';
import { op, supabaseMock } from './helpers/supabaseMock';

const state = vi.hoisted(() => {
  // The page checks once, when it loads, whether the browser can show pushes.
  Object.assign(window, { Notification: { permission: 'default' }, PushManager: {} });
  Object.assign(navigator, { serviceWorker: {} });
  return { tags: [] as unknown[], update: vi.fn() };
});

vi.mock('@/lib/supabase', async () => (await import('./helpers/supabaseMock')).supabaseModule);
vi.mock('@/tanstack/notifications', () => ({
  useNotificationTags: () => ({ data: state.tags, isLoading: false }),
  useNotificationTopics: () => ({
    data: [
      { topic: 'event.created', scope_type: 'event', default_enabled: true, description: 'Neues Event' },
      { topic: 'event.reminder', scope_type: 'event', default_enabled: false, description: 'Erinnerung' },
      { topic: 'item.moved', scope_type: 'item', default_enabled: true, description: 'Gegenstand' },
      { topic: 'moon.full', scope_type: 'moon', default_enabled: true, description: 'Vollmond' },
    ],
  }),
  useUpdateNotificationPreferences: () => ({ mutate: state.update }),
}));

const user = { id: 'anna' } as UserWithGroups;
const newSubscription = {
  endpoint: 'https://push.example/new',
  getKey: () => new Uint8Array([1, 2, 3]).buffer,
  unsubscribe: vi.fn(async () => true),
};
let current: typeof newSubscription | null;
const subscribe = vi.fn(async () => (current = newSubscription));

const renderTab = (permission: NotificationPermission = 'granted') => {
  vi.stubGlobal('Notification', { permission });
  render(<NotificationsTab user={user} />);
};
const pushSwitch = () => screen.getByRole('switch', { name: /Push auf diesem Gerät/ });
const saved = () => supabaseMock.queries.filter((query) => query.rpc === 'upsert_webpush_subscription');
const revoked = () => supabaseMock.queries.filter((query) => op(query, 'update'));

beforeEach(() => {
  supabaseMock.reset();
  vi.clearAllMocks();
  state.tags = [];
  current = null;
  vi.stubEnv('VITE_VAPID_PUBLIC_KEY', 'BKey');
  const registration = { pushManager: { getSubscription: async () => current, subscribe } };
  vi.stubGlobal('navigator', { ...navigator, serviceWorker: { ready: Promise.resolve(registration) } });
  supabaseMock.respond = () => ({ data: { id: 1 }, error: null });
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  localStorage.clear();
});

describe('NotificationsTab', () => {
  test('turning push on subscribes and saves this device', async () => {
    localStorage.setItem('push:optedOut', '1');
    renderTab();
    fireEvent.click(pushSwitch());
    await waitFor(() => expect(pushSwitch()).toBeChecked());
    expect(saved()[0].args).toMatchObject({ p_endpoint: 'https://push.example/new' });
    expect(localStorage.getItem('push:optedOut')).toBeNull();
  });

  test('turning push off revokes the device and keeps it off', async () => {
    current = newSubscription;
    renderTab();
    await waitFor(() => expect(pushSwitch()).toBeChecked());
    fireEvent.click(pushSwitch());
    await waitFor(() => expect(pushSwitch()).not.toBeChecked());
    expect(op(revoked()[0], 'eq')).toEqual(['endpoint', 'https://push.example/new']);
    expect(newSubscription.unsubscribe).toHaveBeenCalled();
    expect(localStorage.getItem('push:optedOut')).toBe('1');
  });

  test('connecting again revokes the old subscription and saves a new one', async () => {
    const old = { ...newSubscription, endpoint: 'https://push.example/old', unsubscribe: vi.fn(async () => true) };
    current = old;
    renderTab();
    fireEvent.click(await screen.findByRole('button', { name: /Neu koppeln/ }));
    await waitFor(() => expect(saved()).toHaveLength(1));
    expect(op(revoked()[0], 'eq')).toEqual(['endpoint', 'https://push.example/old']);
    expect(old.unsubscribe).toHaveBeenCalled();
    expect(saved()[0].args).toMatchObject({ p_endpoint: 'https://push.example/new' });
  });

  test('a failure is shown and push stays off', async () => {
    subscribe.mockRejectedValueOnce(new Error('no network'));
    renderTab();
    fireEvent.click(pushSwitch());
    expect(await screen.findByText('no network')).toBeInTheDocument();
    expect(pushSwitch()).not.toBeChecked();
  });

  test('blocked in the browser: the switch is locked and the topics are hidden', () => {
    renderTab('denied');
    expect(pushSwitch()).toHaveAttribute('aria-disabled', 'true');
    expect(screen.queryByText('Neues Event')).not.toBeInTheDocument();
  });

  test('the newest general setting of a topic wins over its default', () => {
    state.tags = [
      { topic: 'event.reminder', scope_id: null, enabled: false },
      { topic: 'event.reminder', scope_id: null, enabled: true },
      { topic: 'event.created', scope_id: 'one-event', enabled: false },
    ];
    renderTab();
    const events = screen.getByText('Veranstaltungen').closest('section') as HTMLElement;
    expect(within(events).getByText('2/2 an')).toBeInTheDocument();
    fireEvent.click(within(events).getAllByRole('switch')[0]);
    expect(state.update).toHaveBeenCalledWith({ topic: 'event.created', enabled: false, scopeType: 'event' });
  });

  test('topics of an unknown kind get their own card', () => {
    renderTab();
    expect(screen.getByText('moon')).toBeInTheDocument();
  });
});
