import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, expect, test, vi } from 'vitest';

const { reset, confirm, events } = vi.hoisted(() => ({
  reset: vi.fn(),
  confirm: vi.fn(),
  events: { current: [] as unknown[] },
}));
vi.mock('@/lib/supabase', () => ({ supabase: {} }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock('@/contexts/DialogsProvider', () => ({ useDialogs: () => ({ confirm }) }));
vi.mock('@/tanstack/events', () => ({
  useVisibleEvents: () => ({ data: events.current, isError: false, refetch: vi.fn() }),
}));
vi.mock('@/tanstack/user', () => ({
  useCalendarFeedToken: () => ({ data: 'secret', isError: false, refetch: vi.fn() }),
  useResetCalendarFeedToken: () => ({ mutate: reset, isPending: false }),
}));

import { CalendarTab } from '@/features/profile/tabs/CalendarTab';

const writeText = vi.fn();
beforeEach(() => {
  vi.clearAllMocks();
  events.current = [];
  Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
});

test('the copied link follows the chosen events', () => {
  render(<CalendarTab />);
  const copy = screen.getByRole('button', { name: 'Link kopieren' });
  fireEvent.click(copy);
  expect(writeText).toHaveBeenLastCalledWith(expect.stringMatching(/^https:.*\/ical\/secret\/calendar\.ics$/));
  fireEvent.click(screen.getAllByRole('radio')[1]);
  fireEvent.click(copy);
  expect(writeText).toHaveBeenLastCalledWith(expect.stringMatching(/\/ical\/secret\/all\.ics$/));
});

test('Google Calendar opens with the subscription link', () => {
  const open = vi.spyOn(window, 'open').mockReturnValue(null);
  render(<CalendarTab />);
  fireEvent.click(screen.getByRole('button', { name: /Google/ }));
  expect(open.mock.calls[0][0]).toMatch(/^https:\/\/calendar\.google\.com\/calendar\/r\?cid=webcal%3A%2F%2F/);
});

const DAY = 24 * 60 * 60 * 1000;
const event = (title: string, user_state: string | null, daysAhead: number, changes = {}) => ({
  id: title,
  title,
  user_state,
  isCancelled: false,
  user_group_role: 'user',
  place: null,
  startingDateTime: new Date(Date.now() + daysAhead * DAY).toISOString(),
  endDateTime: new Date(Date.now() + (daysAhead + 0.1) * DAY).toISOString(),
  ...changes,
});

test('the preview shows what each choice puts into the calendar', () => {
  events.current = [
    event('Over', 'Attending', -1),
    event('Cancelled', 'Attending', 1, { isCancelled: true }),
    event('Declined', 'Declined', 2),
    event('Accepted', 'Attending', 3),
    event('Open', null, 4),
    event('Trainer', 'AttendingAsTrainer', 5),
    event('Waiting', 'Waiting', 6),
  ];
  render(<CalendarTab />);
  const titles = () => screen.queryAllByRole('listitem').map((row) => row.querySelector('.truncate')?.textContent);
  expect(titles()).toEqual(['Accepted', 'Trainer']);
  expect(screen.queryByText('Ohne Antwort')).not.toBeInTheDocument();

  fireEvent.click(screen.getAllByRole('radio')[1]);
  expect(titles()).toEqual(['Accepted', 'Open', 'Trainer']);
  expect(screen.getByText('Ohne Antwort')).toBeInTheDocument();
  expect(screen.getByText('und 1 weiterer')).toBeInTheDocument();
});

test('of groups the user is no member of, only accepted events are in the calendar', () => {
  events.current = [
    event('Coached', 'AttendingAsTrainer', 1, { user_group_role: null }),
    event('Not mine', null, 2, { user_group_role: null }),
    event('Requested', null, 3, { user_group_role: 'joinRequested' }),
  ];
  render(<CalendarTab />);
  expect(screen.getByText('Coached')).toBeInTheDocument();
  fireEvent.click(screen.getAllByRole('radio')[1]);
  expect(screen.getAllByRole('listitem')).toHaveLength(1);
  expect(screen.getByText('Coached')).toBeInTheDocument();
});

test('without an accepted event the preview says what will happen', () => {
  events.current = [event('Open', null, 1)];
  render(<CalendarTab />);
  expect(screen.queryAllByRole('listitem')).toHaveLength(0);
  expect(screen.getByText(/Keine Zusage in den nächsten 8 Wochen/)).toBeInTheDocument();
});

test('the link is only reset after a confirmation', async () => {
  confirm.mockResolvedValueOnce(false).mockResolvedValueOnce(true);
  render(<CalendarTab />);
  const button = screen.getByRole('button', { name: /zurücksetzen/i });
  fireEvent.click(button);
  await vi.waitFor(() => expect(confirm).toHaveBeenCalledTimes(1));
  expect(reset).not.toHaveBeenCalled();
  fireEvent.click(button);
  await vi.waitFor(() => expect(reset).toHaveBeenCalledTimes(1));
});
