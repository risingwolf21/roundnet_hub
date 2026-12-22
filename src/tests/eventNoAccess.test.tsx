import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, test, vi } from 'vitest';

const { info, joinRole, mutateAsync, refetchUserGrants } = vi.hoisted(() => ({
  info: { current: null as Record<string, unknown> | null },
  joinRole: { current: '' },
  mutateAsync: vi.fn(() => Promise.resolve()),
  refetchUserGrants: vi.fn(),
}));

vi.mock('@/lib/supabase', async () => (await import('./helpers/supabaseMock')).supabaseModule);
vi.mock('@sentry/react', () => ({ captureException: vi.fn() }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock('@/components/ui/appbar', () => ({ AppBar: ({ title }: { title?: string }) => <header>{title}</header> }));
vi.mock('@/features/auth/GrantsContext', () => ({ useGrants: () => ({ user: { id: 'me' }, refetchUserGrants }) }));
vi.mock('@/features/events/EventInformation/EventInformationError', () => ({
  EventInformationError: () => <p>error page</p>,
}));
vi.mock('@/features/events/EventInformation/EventInformationSkeleton', () => ({
  EventInformationSkeleton: () => <p>loading</p>,
}));
vi.mock('@/tanstack/events', () => ({ useEventAccessInfo: () => ({ data: info.current, isLoading: false }) }));
vi.mock('@/tanstack/groups', () => ({
  useJoinGroup: (_group: string, _user: unknown, role: string) => {
    joinRole.current = role;
    return { mutateAsync, isPending: false };
  },
}));

import { EventNoAccess } from '@/features/events/EventInformation/EventNoAccess';
import { MemoryRouter } from 'react-router';

const base = {
  event_title: 'Montagstraining',
  starting_date_time: '2026-12-21T18:00:00Z',
  end_date_time: '2026-12-21T20:00:00Z',
  group_id: 'g1',
  group_name: 'Anfänger',
  findable: true,
  can_join_directly: true,
  my_role: null,
};

const renderPage = (overrides: Record<string, unknown> | null) => {
  info.current = overrides && { ...base, ...overrides };
  render(
    <MemoryRouter>
      <EventNoAccess eventId="e1" />
    </MemoryRouter>
  );
};

describe('EventNoAccess', () => {
  beforeEach(() => vi.clearAllMocks());

  test('an open group: shows the event and group, joins directly and refreshes the grants', async () => {
    renderPage({});
    expect(screen.getByText('Du bist nicht in der Gruppe „Anfänger“')).toBeInTheDocument();
    expect(screen.getByText('Montagstraining')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Gruppe ansehen' })).toBeInTheDocument();
    expect(joinRole.current).toBe('user');

    await userEvent.click(screen.getByRole('button', { name: 'Gruppe beitreten' }));
    expect(mutateAsync).toHaveBeenCalled();
    await waitFor(() => expect(refetchUserGrants).toHaveBeenCalled());
  });

  test('a group that needs a request: the button sends a join request', () => {
    renderPage({ can_join_directly: false });
    expect(screen.getByRole('button', { name: 'Beitritt anfragen' })).toBeInTheDocument();
    expect(joinRole.current).toBe('joinRequested');
  });

  test('a sent request: pending state instead of the button', () => {
    renderPage({ can_join_directly: false, my_role: 'joinRequested' });
    expect(screen.getByRole('button', { name: 'Anfrage gesendet' })).toBeDisabled();
    expect(screen.getByText('Du siehst das Event, sobald ein Admin dich annimmt.')).toBeInTheDocument();
  });

  test('a hidden group: name and "ask an admin", no button and no group link', () => {
    renderPage({ findable: false });
    expect(screen.getByText(/Frag einen Admin der Gruppe/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /beitreten|anfragen|Gruppe ansehen/ })).toBeNull();
  });

  test('an unknown or deleted event keeps the error page', () => {
    renderPage(null);
    expect(screen.getByText('error page')).toBeInTheDocument();
  });

  test('already a member: error page, not a join offer', () => {
    renderPage({ my_role: 'user' });
    expect(screen.getByText('error page')).toBeInTheDocument();
  });
});
