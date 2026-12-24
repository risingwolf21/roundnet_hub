import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, expect, test, vi } from 'vitest';

const { reset, confirm } = vi.hoisted(() => ({ reset: vi.fn(), confirm: vi.fn() }));
vi.mock('@/lib/supabase', () => ({ supabase: {} }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock('@/contexts/DialogsProvider', () => ({ useDialogs: () => ({ confirm }) }));
vi.mock('@/tanstack/user', () => ({
  useCalendarFeedToken: () => ({ data: 'secret', isError: false, refetch: vi.fn() }),
  useResetCalendarFeedToken: () => ({ mutate: reset, isPending: false }),
}));

import { CalendarTab } from '@/features/profile/tabs/CalendarTab';

const writeText = vi.fn();
beforeEach(() => {
  vi.clearAllMocks();
  Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
});

test('the copied link follows the chosen events', () => {
  render(<CalendarTab userAttendance={[]} />);
  const copy = screen.getByRole('button', { name: 'Link kopieren' });
  fireEvent.click(copy);
  expect(writeText).toHaveBeenLastCalledWith(expect.stringMatching(/^https:.*\/ical\/secret\/calendar\.ics$/));
  fireEvent.click(screen.getAllByRole('radio')[1]);
  fireEvent.click(copy);
  expect(writeText).toHaveBeenLastCalledWith(expect.stringMatching(/\/ical\/secret\/all\.ics$/));
});

test('Google Calendar opens with the subscription link', () => {
  const open = vi.spyOn(window, 'open').mockReturnValue(null);
  render(<CalendarTab userAttendance={[]} />);
  fireEvent.click(screen.getByRole('button', { name: /Google/ }));
  expect(open.mock.calls[0][0]).toMatch(/^https:\/\/calendar\.google\.com\/calendar\/r\?cid=webcal%3A%2F%2F/);
});

test('two events on one day count as one day', () => {
  const today = new Date();
  render(<CalendarTab userAttendance={[today, new Date(today)]} />);
  expect(screen.getByText('1', { selector: '.text-2xl' })).toBeInTheDocument();
});

test('the link is only reset after a confirmation', async () => {
  confirm.mockResolvedValueOnce(false).mockResolvedValueOnce(true);
  render(<CalendarTab userAttendance={[]} />);
  const button = screen.getByRole('button', { name: /zurücksetzen/i });
  fireEvent.click(button);
  await vi.waitFor(() => expect(confirm).toHaveBeenCalledTimes(1));
  expect(reset).not.toHaveBeenCalled();
  fireEvent.click(button);
  await vi.waitFor(() => expect(reset).toHaveBeenCalledTimes(1));
});
