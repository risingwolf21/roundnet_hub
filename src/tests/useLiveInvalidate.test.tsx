import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook } from '@testing-library/react';
import React from 'react';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { supabaseMock } from './helpers/supabaseMock';

vi.mock('@/lib/supabase', async () => (await import('./helpers/supabaseMock')).supabaseModule);
const { captureException } = vi.hoisted(() => ({ captureException: vi.fn() }));
vi.mock('@sentry/react', () => ({ captureException }));

import { useLiveInvalidate } from '@/lib/useLiveInvalidate';

let client: QueryClient;
const wrapper = ({ children }: { children: React.ReactNode }) => (
  <QueryClientProvider client={client}>{children}</QueryClientProvider>
);

beforeEach(() => {
  vi.useFakeTimers();
  supabaseMock.reset();
  captureException.mockReset();
  client = new QueryClient();
});
afterEach(() => vi.useRealTimers());

const render = (enabled = true) =>
  renderHook(
    () =>
      useLiveInvalidate(
        'test',
        [
          { table: 'event_comments', filter: 'event=eq.e1', allDeletes: true },
          { table: 'user_grants_changed', filter: 'user=eq.u1' },
          { schema: 'games', table: 'sets' },
        ],
        [['a'], ['b', 1]],
        enabled
      ),
    { wrapper }
  );

describe('useLiveInvalidate', () => {
  test('subscribes one channel; only a filtered table with allDeletes gets an unfiltered DELETE binding', () => {
    const { unmount } = render();
    expect(supabaseMock.channels).toHaveLength(1);
    const [ch] = supabaseMock.channels;
    expect(ch.subscribed).toBe(true);
    expect(ch.on.filter((args) => args[0] === 'postgres_changes').map((args) => args[1])).toEqual([
      { event: '*', schema: 'public', table: 'event_comments', filter: 'event=eq.e1' },
      { event: 'DELETE', schema: 'public', table: 'event_comments' },
      { event: '*', schema: 'public', table: 'user_grants_changed', filter: 'user=eq.u1' },
      { event: '*', schema: 'games', table: 'sets' },
    ]);
    unmount();
    expect(supabaseMock.removedChannels).toEqual([ch]);
  });

  test('two hooks with the same name get separate channels', () => {
    render();
    render();
    expect(new Set(supabaseMock.channels.map((c) => c.name)).size).toBe(2);
  });

  test('does nothing while disabled', () => {
    render(false);
    expect(supabaseMock.channels).toHaveLength(0);
  });

  test('a change invalidates every key once (debounced)', () => {
    const spy = vi.spyOn(client, 'invalidateQueries');
    render();
    const handler = supabaseMock.channels[0].on[0][2] as () => void;
    act(() => {
      handler();
      handler();
      vi.advanceTimersByTime(200);
    });
    expect(spy.mock.calls.map((c) => c[0])).toEqual([{ queryKey: ['a'] }, { queryKey: ['b', 1] }]);
  });

  test('reloads after a reconnect, not after the first subscribe', () => {
    const spy = vi.spyOn(client, 'invalidateQueries');
    render();
    const status = supabaseMock.channels[0].statusCallback!;
    act(() => {
      status('SUBSCRIBED');
      vi.advanceTimersByTime(200);
    });
    expect(spy).not.toHaveBeenCalled();
    act(() => {
      status('CLOSED');
      status('SUBSCRIBED');
      vi.advanceTimersByTime(200);
    });
    expect(spy).toHaveBeenCalledTimes(2);
  });

  test('reports a channel that never subscribed to Sentry, but not a later drop', () => {
    render();
    const status = supabaseMock.channels[0].statusCallback!;
    act(() => status('CHANNEL_ERROR', new Error('Unable to subscribe to changes with given parameters')));
    expect(captureException).toHaveBeenCalledTimes(1);
    act(() => {
      status('SUBSCRIBED');
      status('CHANNEL_ERROR', new Error('socket closed'));
      status('TIMED_OUT');
    });
    expect(captureException).toHaveBeenCalledTimes(1);
  });

  test('does not report a socket error before the first subscribe (offline, no server refusal)', () => {
    render();
    // What realtime-js passes when the WebSocket itself fails (normalizeChannelError, heartbeat).
    act(() => {
      supabaseMock.channels[0].statusCallback!('CHANNEL_ERROR', new Error('socket closed: 1006'));
      supabaseMock.channels[0].statusCallback!('CHANNEL_ERROR', new Error('channel error: transport failure'));
      supabaseMock.channels[0].statusCallback!('CHANNEL_ERROR', new Error('heartbeat timeout'));
    });
    expect(captureException).not.toHaveBeenCalled();
  });

  test('does not report a join refused for an access token that expired while the app slept', () => {
    render();
    // realtime-js joins the server's reason into the message; the auth refresh hands realtime a new token.
    act(() =>
      supabaseMock.channels[0].statusCallback!(
        'CHANNEL_ERROR',
        new Error('InvalidJWTToken: Token has expired 1316 seconds ago')
      )
    );
    expect(captureException).not.toHaveBeenCalled();
  });

  test('reports a failed Postgres Changes subscription after a successful join, once', () => {
    render();
    const ch = supabaseMock.channels[0];
    const system = ch.on.find((args) => args[0] === 'system')![2] as (p: object) => void;
    act(() => {
      ch.statusCallback!('SUBSCRIBED');
      system({ extension: 'postgres_changes', status: 'ok', message: 'Subscribed to PostgreSQL' });
    });
    expect(captureException).not.toHaveBeenCalled();
    act(() => {
      system({
        extension: 'postgres_changes',
        status: 'error',
        message: 'Unable to subscribe to changes with given parameters',
      });
      system({
        extension: 'postgres_changes',
        status: 'error',
        message: 'Unable to subscribe to changes with given parameters',
      });
    });
    expect(captureException).toHaveBeenCalledTimes(1);
  });
});
