import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { beforeEach, describe, expect, test, vi } from 'vitest';

const { list } = vi.hoisted(() => ({
  list: {
    groups: [] as unknown[],
    requests: [] as unknown[],
    expiredTrials: [] as string[],
    error: null as Error | null,
    isPlatformAdmin: false,
  },
}));

vi.mock('@/lib/supabase', async () => (await import('./helpers/supabaseMock')).supabaseModule);
vi.mock('@sentry/react', () => ({ captureException: vi.fn() }));
vi.mock('@/contexts/DialogsProvider', () => ({ useDialogs: () => ({ open: vi.fn() }) }));
vi.mock('@/features/groups/dialogs/CreateOrUpdateGroupDialog', () => ({ CreateOrUpdateGroupDialog: () => null }));
vi.mock('@/hooks/useGrants', () => ({ Has: () => null }));
vi.mock('@/features/auth/GrantsContext', () => ({
  useGrants: () => ({ user: { id: 'me' }, hasPerm: () => list.isPlatformAdmin, refetchUserGrants: vi.fn() }),
}));
vi.mock('@/components/ui/appbar', () => ({ AppBar: () => null }));
vi.mock('@/components/PullToRefresh', () => ({
  PullToRefresh: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));
vi.mock('@/tanstack/groups', () => ({
  useGroups: () => ({ data: list.groups, error: list.error, isLoading: false, refetch: vi.fn() }),
  useJoinGroup: () => ({ mutate: vi.fn(), isPending: false }),
  useRequestedUsersPerGroup: () => ({ data: list.requests, refetch: vi.fn() }),
}));
vi.mock('@/tanstack/notifications', () => ({ useExpiredTrialGroupIds: () => ({ data: list.expiredTrials }) }));

import PublicGroupList from '@/features/groups/PublicGroupList';

const group = (id: string, name: string, myRole: string | null, rest = {}) => ({
  id,
  name,
  description: '',
  color: '#123456',
  access: 'open',
  parent_group: null,
  user_group_role: myRole,
  ...rest,
});

const openList = () =>
  render(
    <MemoryRouter initialEntries={['/groups/list']}>
      <Routes>
        <Route path="/groups/list" element={<PublicGroupList />} />
        <Route path="/groups/:groupId" element={<p>Gruppenseite</p>} />
      </Routes>
    </MemoryRouter>
  );

/** The page's texts in reading order, so a test can check what stands under which heading. */
const positionOf = (text: string) => document.body.textContent!.indexOf(text);

beforeEach(() => {
  list.groups = [
    group('new', 'Neue Gruppe', null, { access: 'request' }),
    group('asked', 'Angefragte Gruppe', 'joinRequested'),
    group('mine', 'Zweite Gruppe', 'user', { parent_group: 'led' }),
    group('led', 'Erste Gruppe', 'admin'),
  ];
  list.requests = [{ group: 'led' }, { group: 'led' }, { group: 'new' }];
  list.expiredTrials = [];
  list.error = null;
  list.isPlatformAdmin = false;
});

describe('PublicGroupList', () => {
  test('sorts groups into mine, requested and other ones, each by name', () => {
    openList();

    const order = [
      'Meine Gruppen',
      'Erste Gruppe',
      'Zweite Gruppe',
      'Offene Anfragen',
      'Angefragte Gruppe',
      'Gruppen entdecken',
      'Neue Gruppe',
    ].map(positionOf);
    expect(order).not.toContain(-1);
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(screen.getByText('Untergruppe von Erste Gruppe')).toBeInTheDocument();
  });

  test('tells group admins about open requests of their own groups only', () => {
    openList();

    expect(screen.getByText('2 Beitrittsanfragen warten auf deine Entscheidung.')).toBeInTheDocument();
    expect(screen.getByText('2 Anfragen')).toBeInTheDocument();
  });

  test('a tap opens the group', async () => {
    openList();
    await userEvent.click(screen.getByText('Zweite Gruppe'));

    expect(screen.getByText('Gruppenseite')).toBeInTheDocument();
  });

  test.each([
    ['is waiting for an answer', [], 'Anfrage ausstehend'],
    ['had a trial that ended', ['asked'], 'Probezeit abgelaufen'],
  ])('a tap on a requested group explains that the user %s', async (_case, expiredTrials, title) => {
    list.expiredTrials = expiredTrials;
    openList();
    await userEvent.click(screen.getByText('Angefragte Gruppe'));

    expect(await screen.findByRole('heading', { name: title })).toBeInTheDocument();
  });

  test('platform admins see which groups are hidden', () => {
    list.isPlatformAdmin = true;
    list.groups = [group('secret', 'Geheime Gruppe', null, { access: 'hidden' })];
    openList();

    expect(screen.getByText('Versteckt')).toBeInTheDocument();
  });

  test('more than 8 groups can be searched by name and description', async () => {
    list.groups = Array.from({ length: 9 }, (_, i) =>
      group(`g${i}`, `Gruppe ${i}`, 'user', { description: i === 4 ? 'Halle Nord' : '' })
    );
    openList();
    await userEvent.type(screen.getByRole('searchbox'), 'halle');

    expect(screen.getAllByText(/^Gruppe \d$/)).toHaveLength(1);
    expect(screen.getByText('Gruppe 4')).toBeInTheDocument();
  });

  test('says so when the groups cannot be loaded', () => {
    list.error = new Error('offline');
    openList();

    expect(screen.getByText('Gruppen konnten nicht geladen werden')).toBeInTheDocument();
    expect(screen.queryByText('Meine Gruppen')).toBeNull();
  });
});
