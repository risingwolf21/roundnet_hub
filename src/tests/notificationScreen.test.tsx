import { fireEvent, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';

const { state, dismiss, clearAll, navigate, confirm } = vi.hoisted(() => ({
  state: { notifications: [] as unknown[] },
  dismiss: vi.fn((_: unknown, options: { onSettled: () => void }) => options.onSettled()),
  clearAll: vi.fn(),
  navigate: vi.fn(),
  confirm: vi.fn(),
}));
vi.mock('@/lib/supabase', () => ({ supabase: {} }));
vi.mock('react-router', () => ({ useNavigate: () => navigate }));
vi.mock('@/contexts/DialogsProvider', () => ({ useDialogs: () => ({ confirm }) }));
vi.mock('@/features/auth/GrantsContext', () => ({ useGrants: () => ({ user: { id: 'me' } }) }));
vi.mock('@/components/ui/appbar', () => ({ AppBar: () => null }));
vi.mock('@/components/PullToRefresh', () => ({
  PullToRefresh: ({ children }: { children: ReactNode }) => <>{children}</>,
}));
vi.mock('@/tanstack/notifications', () => ({
  useAllNotifications: () => ({ data: state.notifications, isLoading: false, isError: false, refetch: vi.fn() }),
  useDismissNotification: () => ({ mutate: dismiss }),
  useMarkNotificationsAsRead: () => ({ mutate: clearAll, isPending: false }),
  useMarkAllNotificationsRead: () => ({ mutate: vi.fn(), isPending: false }),
}));

import NotificationScreen from '@/features/notifications/NotificationScreen';

const notification = (id: number, created_at: string, changes = {}) => ({
  id,
  created_at,
  title: `Nachricht ${id}`,
  body: null,
  data: null,
  dismissed_at: null,
  ...changes,
});

beforeEach(() => {
  vi.clearAllMocks();
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-24T12:00:00') });
});
afterEach(() => vi.useRealTimers());

test('groups by day, with names for today and yesterday', () => {
  state.notifications = [
    notification(1, '2026-12-24T08:00:00'),
    notification(2, '2026-12-23T08:00:00'),
    notification(3, '2026-12-20T08:00:00'),
  ];
  render(<NotificationScreen />);
  for (const day of [/heute/i, /gestern/i, /Sonntag, 20\. Dezember/]) expect(screen.getByText(day)).toBeInTheDocument();
});

test('opening one marks it as read and goes to its page', () => {
  state.notifications = [
    notification(1, '2026-12-24T08:00:00', { data: { url: '/help' } }),
    notification(2, '2026-12-24T07:00:00'),
  ];
  render(<NotificationScreen />);
  fireEvent.click(screen.getByText('Nachricht 2'));
  expect(navigate).not.toHaveBeenCalled();
  fireEvent.keyDown(screen.getByRole('button', { name: /Nachricht 1/ }), { key: 'Enter' });
  expect(dismiss).toHaveBeenLastCalledWith({ notficationId: 1 }, expect.anything());
  expect(navigate).toHaveBeenCalledWith('/help');
});
