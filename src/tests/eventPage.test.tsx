import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { addDays, addHours, subDays } from 'date-fns';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import type { EventsUserView, FullAttendance } from '@/types/supabaseTypes';

const mocks = vi.hoisted(() => ({
  permissions: [] as string[],
  attendance: [] as unknown[],
  updateAttendance: vi.fn(),
  cancelTraining: vi.fn(),
  deleteTraining: vi.fn(),
  confirm: vi.fn(),
  openDialog: vi.fn(),
}));

vi.mock('@/lib/supabase', async () => (await import('./helpers/supabaseMock')).supabaseModule);
vi.mock('@sentry/react', () => ({ captureException: vi.fn(), withProfiler: (component: unknown) => component }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock('@/components/ui/appbar', () => ({
  AppBar: ({ actions }: { actions?: React.ReactNode }) => <header>{actions}</header>,
}));
vi.mock('@/components/PullToRefresh', () => ({
  PullToRefresh: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));
vi.mock('@/hooks/use-mobile', () => ({ useIsWide: () => false }));
vi.mock('@/contexts/DialogsProvider', () => ({
  useDialogs: () => ({ confirm: mocks.confirm, open: mocks.openDialog, userProfile: vi.fn() }),
}));
vi.mock('@/features/auth/GrantsContext', () => {
  const hasPerm = (wanted: string | string[]) => [wanted].flat().some((perm) => mocks.permissions.includes(perm));
  return { useGrants: () => ({ user: { id: 'me' }, hasPerm, hasFeat: () => false, loading: false }) };
});
vi.mock('@/tanstack/notifications', () => ({
  useNotificationTags: () => ({ data: [], isLoading: false }),
  useUpdateNotificationPreferences: () => ({ mutate: vi.fn() }),
}));
vi.mock('@/tanstack/eventChat', () => ({ useReactToComment: () => ({ mutate: vi.fn() }) }));
vi.mock('@/tanstack/events', () => {
  const list = (data: unknown[] = []) => ({ data, isLoading: false, refetch: vi.fn() });
  return {
    useEvent: () => ({ refetch: vi.fn() }),
    useAttendance: () => list(mocks.attendance),
    useComments: () => list(),
    useEventMatches: () => list(),
    useBringItems: () => list(),
    useAddCommentMutation: () => ({ mutate: vi.fn(), isPending: false }),
    useUpdateAttendanceMutation: () => ({ mutate: mocks.updateAttendance, isPending: false, isPaused: false }),
    useCancelTrainingMutation: () => ({ mutate: mocks.cancelTraining }),
    useDeleteTrainingMutation: () => ({ mutate: mocks.deleteTraining }),
  };
});

import { EventInformation } from '@/features/events/EventInformation';

const now = new Date();
const event = {
  id: 'e1',
  key: 'series-1',
  title: 'Montagstraining',
  description: '',
  startingDateTime: addDays(now, 3).toISOString(),
  endDateTime: addHours(addDays(now, 3), 2).toISOString(),
  answerStart: null,
  answerDeadline: null,
  maxAttendees: null,
  meetingDateTime: null,
  place: null,
  recurrence: 'None',
  required_items: [],
  isCancelled: false,
  group: { id: 'g1', name: 'Anfänger', color: '#2b8a6e' },
  user_group_role: 'user',
  user_state: null,
  series_id: null,
} as unknown as EventsUserView;

const answer = (userId: string, state: EventAttendance, lastUpdate = now) =>
  ({
    event: 'e1',
    state,
    lastUpdate: lastUpdate.toISOString(),
    user: { id: userId, name: userId },
  }) as unknown as FullAttendance;

const renderPage = (changes: Partial<EventsUserView> = {}) =>
  render(
    <MemoryRouter>
      <EventInformation event={{ ...event, ...changes }} selectedEventPlace={null} keyHolders={[]} />
    </MemoryRouter>
  );

const button = (name: string) => screen.getByRole('button', { name });
const noButton = (name: string) => expect(screen.queryByRole('button', { name })).toBeNull();
const sentAnswer = () => mocks.updateAttendance.mock.calls[0][0].newState;

beforeEach(() => {
  vi.clearAllMocks();
  mocks.permissions = ['event.signup'];
  mocks.attendance = [];
});

describe('answer card', () => {
  test('no answer yet: attend and decline', () => {
    renderPage();
    fireEvent.click(button('Teilnehmen'));
    expect(sentAnswer()).toBe('Attending');
    expect(button('Absagen')).toBeEnabled();
    noButton('Als Trainer teilnehmen');
  });

  test('attending: a chip instead of the button, declining stays possible', () => {
    renderPage({ user_state: 'Attending' });
    noButton('Teilnehmen');
    expect(screen.getByText('Zugesagt')).toBeInTheDocument();
    fireEvent.click(button('Absagen'));
    expect(sentAnswer()).toBe('Declined');
  });

  test('declined: a chip instead of the button, attending stays possible', () => {
    renderPage({ user_state: 'Declined' });
    noButton('Absagen');
    expect(screen.getByText('Abgesagt')).toBeInTheDocument();
    expect(button('Teilnehmen')).toBeEnabled();
  });

  test('full event: waiting list instead of attending', () => {
    mocks.attendance = [answer('anna', 'Attending')];
    renderPage({ maxAttendees: 1 });
    noButton('Teilnehmen');
    fireEvent.click(button('Warteliste'));
    expect(sentAnswer()).toBe('Waiting');
  });

  test('full event: whoever attends already keeps the chip', () => {
    mocks.attendance = [answer('me', 'Attending')];
    renderPage({ maxAttendees: 1, user_state: 'Attending' });
    noButton('Warteliste');
    expect(screen.getByText('Zugesagt')).toBeInTheDocument();
  });

  test('on the waiting list: shows the place by time of the answer and lets the user leave', () => {
    mocks.attendance = [
      answer('anna', 'Attending'),
      answer('me', 'Waiting', now),
      answer('ben', 'Waiting', subDays(now, 1)),
    ];
    renderPage({ maxAttendees: 1, user_state: 'Waiting' });
    expect(screen.getByText('Du bist auf Wartelisteplatz 2 von 2 für dieses Event')).toBeInTheDocument();
    noButton('Warteliste');
    fireEvent.click(button('Warteliste verlassen'));
    expect(sentAnswer()).toBe('Declined');
  });

  test('deadline passed: request instead of attending, also when the event is full', () => {
    mocks.attendance = [answer('anna', 'Attending')];
    renderPage({ maxAttendees: 1, answerDeadline: subDays(now, 1).toISOString() });
    noButton('Teilnehmen');
    noButton('Warteliste');
    fireEvent.click(button('Teilnahme anfragen'));
    expect(sentAnswer()).toBe('RequestedAttendance');
  });

  test('requested attendance: a chip instead of the button', () => {
    renderPage({ user_state: 'RequestedAttendance', answerDeadline: subDays(now, 1).toISOString() });
    noButton('Teilnahme anfragen');
    expect(screen.getByText('Angefragt')).toBeInTheDocument();
  });

  test.each([
    ['cancelled', { isCancelled: true }],
    ['already running', { startingDateTime: subDays(now, 1).toISOString() }],
    ['not open for answers yet', { answerStart: addDays(now, 1).toISOString() }],
  ])('%s: the buttons are disabled', (_name, changes) => {
    renderPage(changes);
    expect(button('Teilnehmen')).toBeDisabled();
    expect(button('Absagen')).toBeDisabled();
  });

  test('over: only the given answer is left', () => {
    renderPage({
      user_state: 'AttendingAsTrial',
      startingDateTime: subDays(now, 2).toISOString(),
      endDateTime: subDays(now, 1).toISOString(),
    });
    expect(screen.getByText('Als Probetraining zugesagt')).toBeInTheDocument();
    noButton('Absagen');
  });

  test('trainers can sign up as trainer', () => {
    mocks.permissions = ['event.signup.trainer'];
    renderPage();
    noButton('Teilnehmen');
    fireEvent.click(button('Als Trainer teilnehmen'));
    expect(sentAnswer()).toBe('AttendingAsTrainer');
  });
});

describe('event of a group the user is no member of', () => {
  test('shows the event without an answer card and links to the group', () => {
    renderPage({ user_group_role: null });
    expect(screen.getByText('Du bist kein Mitglied von Anfänger')).toBeInTheDocument();
    expect(button('Zur Gruppe')).toBeInTheDocument();
    noButton('Teilnehmen');
  });

  test('a coach can take the training and withdraw again', () => {
    mocks.permissions = ['event.signup.trainer'];
    const { unmount } = renderPage({ user_group_role: null });
    fireEvent.click(button('Als Trainer teilnehmen'));
    expect(sentAnswer()).toBe('AttendingAsTrainer');
    noButton('Absagen');
    unmount();

    renderPage({ user_group_role: null, user_state: 'AttendingAsTrainer' });
    expect(button('Absagen')).toBeEnabled();
  });
});

describe('attendance tab', () => {
  const openAttendance = () => fireEvent.click(screen.getByRole('tab', { name: /Teilnehmer/ }));

  beforeEach(() => {
    mocks.permissions = ['event.manage.attendees'];
    mocks.attendance = [answer('anna', 'RequestedAttendance'), answer('ben', 'Waiting')];
  });

  test('whoever manages attendees accepts and declines other people', () => {
    renderPage();
    openAttendance();
    fireEvent.click(button('anna ablehnen'));
    expect(mocks.updateAttendance.mock.lastCall![0]).toMatchObject({ newState: 'Declined', user: { id: 'anna' } });
    fireEvent.click(button('ben annehmen'));
    expect(mocks.updateAttendance.mock.lastCall![0]).toMatchObject({ newState: 'Attending', user: { id: 'ben' } });
    noButton('ben ablehnen');
  });

  test('not in an event of another group', () => {
    renderPage({ user_group_role: null });
    openAttendance();
    noButton('ben annehmen');
  });
});

describe('event menu', () => {
  const openMenu = async () => {
    const [menuButton] = screen
      .getAllByRole('button')
      .filter((element) => element.getAttribute('aria-haspopup') === 'menu');
    fireEvent.click(menuButton);
    return within(await screen.findByRole('menu'));
  };

  test('cancelling asks first and then cancels the event', async () => {
    mocks.permissions = ['event.cancel'];
    mocks.confirm.mockResolvedValue(true);
    renderPage();
    fireEvent.click((await openMenu()).getByRole('menuitem', { name: 'Absagen' }));
    await waitFor(() => expect(mocks.cancelTraining).toHaveBeenCalled());
    expect(mocks.confirm.mock.calls[0][0]).toBe('Training absagen?');
    expect(mocks.cancelTraining.mock.calls[0][0]).toMatchObject({ isCancelled: true });
  });

  test('a cancelled event can take place again', async () => {
    mocks.permissions = ['event.cancel'];
    mocks.confirm.mockResolvedValue(true);
    renderPage({ isCancelled: true });
    fireEvent.click((await openMenu()).getByRole('menuitem', { name: 'Stattfinden' }));
    await waitFor(() => expect(mocks.cancelTraining).toHaveBeenCalled());
    expect(mocks.cancelTraining.mock.calls[0][0]).toMatchObject({ isCancelled: false });
  });

  test('closing the delete dialog deletes nothing', async () => {
    mocks.permissions = ['event.delete'];
    mocks.openDialog.mockResolvedValue(null);
    renderPage();
    fireEvent.click((await openMenu()).getByRole('menuitem', { name: 'Löschen' }));
    await waitFor(() => expect(mocks.openDialog).toHaveBeenCalled());
    expect(mocks.deleteTraining).not.toHaveBeenCalled();
  });

  test('editing asks for the scope and opens the form with the chosen one', async () => {
    mocks.permissions = ['event.edit'];
    mocks.openDialog.mockResolvedValueOnce('UpdateEvent');
    renderPage();
    fireEvent.click((await openMenu()).getByRole('menuitem', { name: 'Event bearbeiten' }));
    await waitFor(() => expect(mocks.openDialog).toHaveBeenCalledTimes(2));
    expect(mocks.openDialog.mock.calls[1][1]).toMatchObject({
      option: 'UpdateEvent',
      event: { id: 'e1', group: 'g1' },
    });
  });
});
