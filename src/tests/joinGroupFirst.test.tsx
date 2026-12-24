import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, test, vi } from 'vitest';

const { groups, expiredTrials } = vi.hoisted(() => ({
  groups: { current: [] as unknown[] | undefined },
  expiredTrials: { current: [] as string[] },
}));

vi.mock('@/lib/supabase', async () => (await import('./helpers/supabaseMock')).supabaseModule);
vi.mock('@sentry/react', () => ({ captureException: vi.fn() }));
vi.mock('@/components/ui/appbar', () => ({ AppBar: () => null }));
vi.mock('@/features/auth/GrantsContext', () => ({
  useGrants: () => ({ user: { id: 'me' }, hasPerm: () => false, refetchUserGrants: vi.fn() }),
}));
vi.mock('@/tanstack/groups', () => ({
  useGroups: () => ({ data: groups.current, isLoading: false }),
  useJoinGroup: () => ({ mutate: vi.fn(), isPending: false }),
}));
vi.mock('@/tanstack/notifications', () => ({ useExpiredTrialGroupIds: () => ({ data: expiredTrials.current }) }));

import FeatureLockedRouteElement from '@/components/FeatureLockedRouteElement';

const group = (name: string, access: string, role: string | null) => ({
  id: name,
  name,
  access,
  user_group_role: role,
  color: '#123456',
  description: '',
});
const openLockedPage = (shown: unknown[] | undefined) => {
  groups.current = shown;
  render(<FeatureLockedRouteElement />, { wrapper: MemoryRouter });
};

const LOCKED = 'Feature nicht freigeschaltet';

describe('a locked page', () => {
  beforeEach(() => {
    expiredTrials.current = [];
  });

  test('without any group: offers the groups to join instead of the locked message', () => {
    openLockedPage([group('Verein', 'request', null), group('Offen', 'open', null)]);
    expect(screen.getByText('Tritt zuerst einer Gruppe bei')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Anfragen' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Beitreten' })).toBeInTheDocument();
    expect(screen.queryByText(LOCKED)).not.toBeInTheDocument();
  });

  test('with an open request: says which group has to answer', () => {
    openLockedPage([group('Verein', 'request', 'joinRequested')]);
    expect(screen.getByText('Deine Anfrage wartet auf einen Admin')).toBeInTheDocument();
    expect(screen.getByText(/aus der Gruppe: Verein/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Anfragen' })).not.toBeInTheDocument();
  });

  test('after a trial: says that the trial is over, not that a request waits', () => {
    expiredTrials.current = ['Verein'];
    openLockedPage([group('Verein', 'request', 'joinRequested')]);
    expect(screen.getByText('Probezeit abgelaufen')).toBeInTheDocument();
    expect(screen.queryByText('Deine Anfrage wartet auf einen Admin')).not.toBeInTheDocument();
  });

  test('no group to join: says to ask an admin', () => {
    openLockedPage([]);
    expect(screen.getByText(/Frag einen Admin, ob er dich aufnimmt/)).toBeInTheDocument();
  });

  test.each(['user', 'trial', 'admin'])('in a group as %s: the feature is what is missing', (role) => {
    openLockedPage([group('Verein', 'request', role)]);
    expect(screen.getByText(LOCKED)).toBeInTheDocument();
  });

  test('when the groups could not be loaded: the locked message', () => {
    openLockedPage(undefined);
    expect(screen.getByText(LOCKED)).toBeInTheDocument();
  });
});
