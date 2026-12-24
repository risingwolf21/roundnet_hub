import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook } from '@testing-library/react';
import React from 'react';
import { beforeEach, describe, expect, test, vi } from 'vitest';

const { testQueryClient, repo } = vi.hoisted(() => ({
  testQueryClient: { current: null as unknown as QueryClient },
  repo: { markAllNotificationsRead: vi.fn(), dismissNotification: vi.fn() },
}));

vi.mock('@/lib/queryClient', () => ({
  get queryClient() {
    return testQueryClient.current;
  },
}));
vi.mock('@/lib/supabase', () => ({ supabase: {} }));
vi.mock('@/repository/NotificationsRepository', () => ({ NotificationsRepository: repo }));
vi.mock('@sentry/react', () => ({ captureException: vi.fn() }));

import { notificationKeys, useDismissNotification, useMarkAllNotificationsRead } from '@/tanstack/notifications';
import { Notification } from 'types/supabase';

const wrapper = ({ children }: { children: React.ReactNode }) => (
  <QueryClientProvider client={testQueryClient.current}>{children}</QueryClientProvider>
);

const user = { id: 'anna', name: 'Anna' } as User;
const notification = (id: string, dismissed_at: string | null) =>
  ({ id, title: id, dismissed_at }) as unknown as Notification;

describe('useMarkAllNotificationsRead', () => {
  beforeEach(() => {
    testQueryClient.current = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });
    repo.markAllNotificationsRead.mockReset();
  });

  test('marks every unread notification as read at once and keeps them in the list', async () => {
    let finish!: () => void;
    repo.markAllNotificationsRead.mockReturnValue(new Promise<null>((resolve) => (finish = () => resolve(null))));
    testQueryClient.current.setQueryData(notificationKeys.all, [
      notification('a', null),
      notification('b', '2026-11-01T10:00:00Z'),
      notification('c', null),
    ]);

    const { result } = renderHook(() => useMarkAllNotificationsRead(user), { wrapper });
    act(() => result.current.mutate());

    await vi.waitFor(() => expect(repo.markAllNotificationsRead).toHaveBeenCalledWith('anna'));
    const list = testQueryClient.current.getQueryData<Notification[]>(notificationKeys.all)!;
    expect(list).toHaveLength(3);
    expect(list.every((x) => x.dismissed_at)).toBe(true);
    expect(list[1].dismissed_at).toBe('2026-11-01T10:00:00Z');

    await act(async () => finish());
  });

  test('sets the unread count to 0 at once and restores it when saving fails', async () => {
    let fail!: () => void;
    repo.markAllNotificationsRead.mockReturnValue(
      new Promise<null>((_, reject) => (fail = () => reject(new Error('offline'))))
    );
    testQueryClient.current.setQueryData(notificationKeys.all, [notification('a', null), notification('b', null)]);
    testQueryClient.current.setQueryData(notificationKeys.unreadCount(), 2);

    const { result } = renderHook(() => useMarkAllNotificationsRead(user), { wrapper });
    act(() => result.current.mutate());

    await vi.waitFor(() => expect(testQueryClient.current.getQueryData(notificationKeys.unreadCount())).toBe(0));
    // The list keeps its own data: it is not overwritten with the count (and vice versa).
    expect(testQueryClient.current.getQueryData<Notification[]>(notificationKeys.all)).toHaveLength(2);

    await act(async () => fail());
    await vi.waitFor(() => expect(testQueryClient.current.getQueryData(notificationKeys.unreadCount())).toBe(2));
  });
});

describe('useDismissNotification', () => {
  beforeEach(() => {
    testQueryClient.current = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });
    repo.dismissNotification.mockReset();
  });

  test('counts an unread notification down at once and restores list and count when saving fails', async () => {
    let fail!: () => void;
    repo.dismissNotification.mockReturnValue(
      new Promise<null>((_, reject) => (fail = () => reject(new Error('offline'))))
    );
    testQueryClient.current.setQueryData(notificationKeys.all, [notification('a', null), notification('b', null)]);
    testQueryClient.current.setQueryData(notificationKeys.unreadCount(), 2);

    const { result } = renderHook(() => useDismissNotification(), { wrapper });
    act(() => result.current.mutate({ notficationId: 'a' }));

    await vi.waitFor(() => expect(testQueryClient.current.getQueryData(notificationKeys.unreadCount())).toBe(1));
    expect(testQueryClient.current.getQueryData<Notification[]>(notificationKeys.all)![0].dismissed_at).toBeTruthy();

    await act(async () => fail());
    await vi.waitFor(() => expect(testQueryClient.current.getQueryData(notificationKeys.unreadCount())).toBe(2));
    expect(testQueryClient.current.getQueryData<Notification[]>(notificationKeys.all)![0].dismissed_at).toBeNull();
  });
});
