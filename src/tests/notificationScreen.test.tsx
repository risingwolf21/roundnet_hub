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
  useDismissNotifications: () => ({ mutate: dismiss }),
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
  expect(dismiss).toHaveBeenLastCalledWith({ notificationIds: [1] }, expect.anything());
  expect(navigate).toHaveBeenCalledWith('/help');
});

const entry = (id: number, time: string, changes = {}) =>
  notification(id, `2026-12-24T${time}`, {
    title: 'Liegestütz-Challenge',
    body: `Eintrag ${id}`,
    topic: 'challenge.entry.added',
    data: { url: '/challenges/1' },
    ...changes,
  });

test('several about the same page become one entry that unfolds and opens the page', () => {
  state.notifications = [entry(3, '09:00:00'), entry(2, '08:00:00'), entry(1, '07:00:00')];
  render(<NotificationScreen />);
  expect(screen.getAllByText('Liegestütz-Challenge')).toHaveLength(1);
  expect(screen.getByLabelText('3 Mitteilungen')).toBeInTheDocument();
  expect(screen.queryByText('Eintrag 1')).not.toBeInTheDocument();

  fireEvent.click(screen.getByRole('button', { name: /Liegestütz-Challenge/ }));
  expect(screen.getByText('Eintrag 1')).toBeInTheDocument();
  expect(dismiss).not.toHaveBeenCalled();

  fireEvent.click(screen.getByRole('button', { name: 'Öffnen' }));
  expect(dismiss).toHaveBeenCalledWith({ notificationIds: [3, 2, 1] }, expect.anything());
  expect(navigate).toHaveBeenCalledWith('/challenges/1');
});

test('a new one does not join those already read, and other pages or days stay apart', () => {
  const read = { dismissed_at: '2026-12-24T08:30:00' };
  state.notifications = [
    entry(5, '09:00:00'),
    entry(4, '08:00:00', read),
    entry(3, '07:00:00', read),
    entry(2, '06:00:00', { data: { url: '/challenges/2' } }),
    entry(1, '06:00:00', { created_at: '2026-12-23T06:00:00' }),
  ];
  render(<NotificationScreen />);
  expect(screen.getAllByText('Liegestütz-Challenge')).toHaveLength(4);
  expect(screen.getByLabelText('2 Mitteilungen')).toBeInTheDocument();
  expect(screen.getByText('Zuletzt: Eintrag 4')).toBeInTheDocument();
  expect(screen.getByText('Eintrag 5')).toBeInTheDocument();
});
