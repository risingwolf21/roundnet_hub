import { render, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

vi.mock('@/lib/supabase', async () => (await import('./helpers/supabaseMock')).supabaseModule);
vi.mock('@/lib/queryClient', () => ({ queryClient: { clear: vi.fn() } }));
vi.mock('@sentry/react', () => ({ captureException: vi.fn() }));

import { signOut } from '@/features/auth/signOut';
import { PUSH_OPTED_OUT_KEY } from '@/features/push/pushSubscription';
import WebPushKeeper from '@/features/push/WebPushKeeper';
import { getDeviceId } from '@/hooks/useDeviceId';
import { op, supabaseClientMock, supabaseMock } from './helpers/supabaseMock';
import type { Session } from '@supabase/supabase-js';

const ENDPOINT = 'https://push.example/abc';
const subscription = {
  endpoint: ENDPOINT,
  getKey: () => new Uint8Array([1, 2, 3]).buffer,
};

beforeEach(() => {
  supabaseMock.reset();
  const registration = { pushManager: { getSubscription: async () => subscription, subscribe: vi.fn() } };
  vi.stubGlobal('navigator', {
    ...navigator,
    serviceWorker: { ready: Promise.resolve(registration), getRegistration: async () => registration },
  });
  vi.stubGlobal('PushManager', function PushManager() {});
  vi.stubGlobal('Notification', { permission: 'granted' });
});

afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
});

describe('WebPushKeeper', () => {
  test('saves the device on every start, even when this device was saved before', async () => {
    // What the old one-time check left behind: it used to skip the save for good.
    localStorage.setItem('push:lastSig', `${ENDPOINT}|${getDeviceId()}`);
    const session = { user: { id: 'anna' } } as Session;

    render(<WebPushKeeper session={session} vapidPublicKey="BKey" />);

    await waitFor(() =>
      expect(supabaseMock.queries.find((q) => q.rpc === 'upsert_webpush_subscription')?.args).toMatchObject({
        p_endpoint: ENDPOINT,
      })
    );
  });

  test('replaces a subscription that was made with an older VAPID key', async () => {
    const unsubscribe = vi.fn(async () => true);
    const fresh = { endpoint: 'https://push.example/new', getKey: subscription.getKey };
    const subscribe = vi.fn(async () => fresh);
    const old = { ...subscription, options: { applicationServerKey: new Uint8Array([9, 9, 9]).buffer }, unsubscribe };
    const registration = { pushManager: { getSubscription: async () => old, subscribe } };
    vi.stubGlobal('navigator', { ...navigator, serviceWorker: { ready: Promise.resolve(registration) } });
    const session = { user: { id: 'anna' } } as Session;

    render(<WebPushKeeper session={session} vapidPublicKey="BKey" />);

    await waitFor(() =>
      expect(supabaseMock.queries.find((q) => q.rpc === 'upsert_webpush_subscription')?.args).toMatchObject({
        p_endpoint: 'https://push.example/new',
      })
    );
    expect(unsubscribe).toHaveBeenCalled();
    expect(subscribe).toHaveBeenCalled();
  });

  test('keeps a subscription that was made with the current VAPID key', async () => {
    const unsubscribe = vi.fn();
    const subscribe = vi.fn();
    const current = {
      ...subscription,
      options: { applicationServerKey: new Uint8Array([4, 40, 164]).buffer },
      unsubscribe,
    };
    const registration = { pushManager: { getSubscription: async () => current, subscribe } };
    vi.stubGlobal('navigator', { ...navigator, serviceWorker: { ready: Promise.resolve(registration) } });
    const session = { user: { id: 'anna' } } as Session;

    render(<WebPushKeeper session={session} vapidPublicKey="BCik" />);

    await waitFor(() =>
      expect(supabaseMock.queries.find((q) => q.rpc === 'upsert_webpush_subscription')?.args).toMatchObject({
        p_endpoint: ENDPOINT,
      })
    );
    expect(unsubscribe).not.toHaveBeenCalled();
    expect(subscribe).not.toHaveBeenCalled();
  });

  test('replaces a subscription the push service rejected, without asking', async () => {
    const unsubscribe = vi.fn(async () => true);
    const fresh = { endpoint: 'https://push.example/new', getKey: subscription.getKey };
    const subscribe = vi.fn(async () => fresh);
    const rejected = { ...subscription, unsubscribe };
    const registration = { pushManager: { getSubscription: async () => rejected, subscribe } };
    vi.stubGlobal('navigator', { ...navigator, serviceWorker: { ready: Promise.resolve(registration) } });
    supabaseMock.respond = (q) => ({
      data:
        q.rpc && (q.args as { p_endpoint: string }).p_endpoint === ENDPOINT
          ? { last_status: 403 }
          : { last_status: null },
      error: null,
    });
    const session = { user: { id: 'anna' } } as Session;

    render(<WebPushKeeper session={session} vapidPublicKey="BKey" />);

    await waitFor(() =>
      expect(
        supabaseMock.queries
          .filter((q) => q.rpc === 'upsert_webpush_subscription')
          .map((q) => (q.args as { p_endpoint: string }).p_endpoint)
      ).toEqual([ENDPOINT, 'https://push.example/new'])
    );
    expect(unsubscribe).toHaveBeenCalled();
    expect(subscribe).toHaveBeenCalledTimes(1);
  });

  test('keeps a subscription that the push service accepts', async () => {
    const unsubscribe = vi.fn();
    const subscribe = vi.fn();
    const registration = {
      pushManager: { getSubscription: async () => ({ ...subscription, unsubscribe }), subscribe },
    };
    vi.stubGlobal('navigator', { ...navigator, serviceWorker: { ready: Promise.resolve(registration) } });
    supabaseMock.respond = () => ({ data: { last_status: 201 }, error: null });
    const session = { user: { id: 'anna' } } as Session;

    render(<WebPushKeeper session={session} vapidPublicKey="BKey" />);

    await waitFor(() =>
      expect(supabaseMock.queries.find((q) => q.rpc === 'upsert_webpush_subscription')).toBeDefined()
    );
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(supabaseMock.queries.filter((q) => q.rpc === 'upsert_webpush_subscription')).toHaveLength(1);
    expect(unsubscribe).not.toHaveBeenCalled();
    expect(subscribe).not.toHaveBeenCalled();
  });

  test('does not ask for the permission at the start of the app', async () => {
    const requestPermission = vi.fn(async () => 'granted');
    vi.stubGlobal('Notification', { permission: 'default', requestPermission });

    render(<WebPushKeeper session={{ user: { id: 'anna' } } as Session} vapidPublicKey="BKey" />);

    // Let the effect run to completion before checking that it did nothing.
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(requestPermission).not.toHaveBeenCalled();
    expect(supabaseMock.queries).toEqual([]);
  });

  test('leaves the device alone after the person turned push off', async () => {
    localStorage.setItem(PUSH_OPTED_OUT_KEY, '1');
    const session = { user: { id: 'anna' } } as Session;

    render(<WebPushKeeper session={session} vapidPublicKey="BKey" />);

    // Let the effect run to completion before checking that it saved nothing.
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(supabaseMock.queries.find((q) => q.rpc === 'upsert_webpush_subscription')).toBeUndefined();
  });
});

describe('signOut', () => {
  test("revokes this device's subscription before the session ends", async () => {
    const calls: string[] = [];
    supabaseMock.respond = (q) => {
      calls.push(q.table ?? q.rpc ?? '');
      return { data: null, error: null };
    };
    Object.assign(supabaseClientMock.auth, {
      signOut: vi.fn(async () => {
        calls.push('auth.signOut');
        return { error: null };
      }),
    });

    await signOut();

    const revoke = supabaseMock.queries.find((q) => q.table === 'web_push_subscriptions');
    expect(revoke?.schema).toBe('notifications');
    expect(op(revoke, 'eq')).toEqual(['endpoint', ENDPOINT]);
    expect(op(revoke, 'update')?.[0]).toHaveProperty('revoked_at');
    expect(calls).toEqual(['web_push_subscriptions', 'auth.signOut']);
  });

  test('a late server error keeps the session of somebody who already logged in again', async () => {
    Object.assign(supabaseClientMock.auth, {
      signOut: vi.fn(async () => {
        localStorage.setItem('sb-local-auth-token', 'new session');
        return { error: new Error('Bad Gateway') };
      }),
    });

    await signOut();

    expect(localStorage.getItem('sb-local-auth-token')).toBe('new session');
  });
});
