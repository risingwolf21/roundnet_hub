import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { toast } from 'sonner';
import { beforeEach, describe, expect, test, vi } from 'vitest';

// Every write is a spy: `succeed` answers it like the server would.
const { page, writes, dialogs, succeed } = vi.hoisted(() => ({
  page: {
    group: null as Record<string, unknown> | null,
    members: [] as unknown[],
    loading: false,
    membersError: null as Error | null,
    isPlatformAdmin: false,
  },
  writes: { add: vi.fn(), remove: vi.fn(), leave: vi.fn(), changeRole: vi.fn(), decline: vi.fn() },
  dialogs: { open: vi.fn(), confirm: vi.fn(), userProfile: vi.fn(), selectMultipleUser: vi.fn() },
  succeed: (_variables: unknown, options?: { onSuccess?: () => void }) => options?.onSuccess?.(),
}));

vi.mock('@/lib/supabase', async () => (await import('./helpers/supabaseMock')).supabaseModule);
vi.mock('@sentry/react', () => ({ captureException: vi.fn() }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock('@/contexts/DialogsProvider', () => ({ useDialogs: () => dialogs }));
vi.mock('@/features/groups/dialogs/CreateOrUpdateGroupDialog', () => ({ CreateOrUpdateGroupDialog: () => null }));
vi.mock('@/features/trials/GuestInvitesCard', () => ({ GuestInvitesCard: () => <p>Gast-Einladungen</p> }));
vi.mock('@/features/trials/TrialMemberParts', () => ({ TrialLimitDialog: () => null, TrialMemberBadges: () => null }));
vi.mock('@/hooks/useGrants', () => ({ Has: ({ children }: { children: React.ReactNode }) => <>{children}</> }));
vi.mock('@/features/auth/GrantsContext', () => ({
  useGrants: () => ({
    user: { id: 'me', name: 'Ich' },
    hasPerm: () => page.isPlatformAdmin,
    refetchUserGrants: vi.fn(),
  }),
}));
vi.mock('@/components/ui/appbar', () => ({
  AppBar: ({ title, actions }: { title?: string; actions?: React.ReactNode }) => (
    <header>
      {title}
      {actions}
    </header>
  ),
}));
vi.mock('@/components/PullToRefresh', () => ({
  PullToRefresh: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));
vi.mock('@/tanstack/groups', () => ({
  useGroup: () => ({ data: page.group, isLoading: page.loading, error: null, refetch: vi.fn() }),
  useGroupAllUsers: () => ({ data: page.members, isLoading: false, error: page.membersError, refetch: vi.fn() }),
  useGroups: () => ({ data: [{ id: 'club', name: 'Roundnet Club' }] }),
  useJoinGroup: () => ({ mutate: vi.fn(), isPending: false }),
  useLeaveGroupMutation: () => ({ mutate: writes.leave, isPending: false }),
  useChangeUserRoleMutation: () => ({ mutate: writes.changeRole }),
  useAddUsersMutation: () => ({ mutate: writes.add }),
  useRemoveUsersMutation: () => ({ mutate: writes.remove, isPending: false }),
  useDeclineRequestMutation: () => ({ mutate: writes.decline }),
}));

import PublicGroupInformation from '@/features/groups/PublicGroupInformation';

const member = (id: string, name: string, role: string) => ({
  role,
  user: { id, name, email: `${id}@mail.test` },
  trial_started_at: null,
});

const ANNA = member('anna', 'Anna Admin', 'admin');
const BEN = member('ben', 'Ben Berg', 'user');
const CARO = member('caro', 'Caro Clay', 'user');
const TIM = member('tim', 'Tim Trial', 'trial');
const RITA = member('rita', 'Rita Request', 'joinRequested');

/** Shows the page to someone with `myRole` in the group. */
const openPage = (path: string, myRole: string | null, group: Record<string, unknown> = {}) => {
  page.group = {
    id: 'g1',
    name: 'Montagstraining',
    color: '#d9480f',
    access: 'open',
    user_group_role: myRole,
    ...group,
  };
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/groups/list" element={<p>Gruppenliste</p>} />
        <Route path="/groups/:groupId" element={<PublicGroupInformation />} />
        <Route path="/groups/:groupId/members" element={<PublicGroupInformation screen="members" />} />
      </Routes>
    </MemoryRouter>
  );
};
const openOverview = (myRole: string | null, group?: Record<string, unknown>) => openPage('/groups/g1', myRole, group);
const openMembers = (myRole: string | null) => openPage('/groups/g1/members', myRole);

const click = (name: string | RegExp) => userEvent.click(screen.getByRole('button', { name }));
const memberMenu = async (name: string, action: string) => {
  await click(`Aktionen für ${name}`);
  await userEvent.click(await screen.findByRole('menuitem', { name: action }));
};

beforeEach(() => {
  vi.clearAllMocks();
  Object.values(writes).forEach((write) => write.mockImplementation(succeed));
  dialogs.confirm.mockResolvedValue(true);
  page.members = [member('me', 'Ich', 'admin'), ANNA, BEN, CARO, TIM];
  page.loading = false;
  page.membersError = null;
  page.isPlatformAdmin = false;
});

describe('group page: changing a member', () => {
  test.each([
    ['Ben Berg', 'Zum Admin machen', 'admin'],
    ['Ben Berg', 'Zum Probemitglied machen', 'trial'],
    ['Anna Admin', 'Admin-Rolle entfernen', 'user'],
    ['Tim Trial', 'Als Vollmitglied aufnehmen', 'user'],
  ])('%s: "%s" saves the role %s', async (name, action, newRole) => {
    openMembers('admin');
    await memberMenu(name, action);

    expect(writes.changeRole.mock.calls[0][0]).toMatchObject({ user: { name }, new_role: newRole });
    expect(toast.success).toHaveBeenCalledWith('Rolle aktualisiert.');
  });

  test('nothing is saved when the question is answered with cancel', async () => {
    dialogs.confirm.mockResolvedValue(false);
    openMembers('admin');
    await memberMenu('Ben Berg', 'Zum Admin machen');
    await memberMenu('Ben Berg', 'Entfernen');

    expect(dialogs.confirm).toHaveBeenCalledTimes(2);
    expect(writes.changeRole).not.toHaveBeenCalled();
    expect(writes.remove).not.toHaveBeenCalled();
  });

  test('removes one member', async () => {
    openMembers('admin');
    await memberMenu('Ben Berg', 'Entfernen');

    expect(writes.remove.mock.calls[0][0]).toEqual({ users: [BEN.user] });
    expect(toast.success).toHaveBeenCalledWith('1 Benutzer wurde aus der Gruppe Montagstraining entfernt');
  });

  test('normal members see no menus and no e-mail addresses, and a tap opens the profile', async () => {
    openMembers('user');

    expect(screen.queryByRole('button', { name: /Aktionen für/ })).toBeNull();
    expect(screen.queryByText('ben@mail.test')).toBeNull();
    await userEvent.click(screen.getByText('Ben Berg'));
    expect(dialogs.userProfile).toHaveBeenCalledWith('ben');
  });
});

describe('group page: selecting members', () => {
  test('removes all selected members at once and ends the selection', async () => {
    openMembers('admin');
    await click('Auswählen');
    expect(screen.getByRole('button', { name: 'Entfernen' })).toBeDisabled();

    await userEvent.click(screen.getByText('Ben Berg'));
    await userEvent.click(screen.getByText('Caro Clay'));
    await userEvent.click(screen.getByText('Anna Admin'));
    await userEvent.click(screen.getByText('Anna Admin'));
    expect(screen.getByText('2 ausgewählt')).toBeInTheDocument();

    await click('Entfernen');
    expect(writes.remove.mock.calls[0][0]).toEqual({ users: [BEN.user, CARO.user] });
    expect(screen.queryByText('2 ausgewählt')).toBeNull();
  });

  test('your own row cannot be selected', async () => {
    openMembers('admin');
    await click('Auswählen');
    await userEvent.click(screen.getByText('Ich'));

    expect(screen.getByText('0 ausgewählt')).toBeInTheDocument();
    expect(dialogs.userProfile).not.toHaveBeenCalled();
  });
});

describe('group page: finding members', () => {
  const manyMembers = Array.from({ length: 9 }, (_, i) => member(`mail${i}`, `Person ${i}`, 'user'));

  test('the search looks at names, and for admins at e-mail addresses too', async () => {
    page.members = manyMembers;
    openMembers('admin');
    await userEvent.type(screen.getByRole('searchbox'), 'MAIL3@');
    expect(screen.getAllByText(/^Person/)).toHaveLength(1);
    expect(screen.getByText('Person 3')).toBeInTheDocument();
  });

  test('normal members cannot search by e-mail address', async () => {
    page.members = manyMembers;
    openMembers('user');
    await userEvent.type(screen.getByRole('searchbox'), 'mail3@');
    expect(screen.getByText('Keine Mitglieder gefunden')).toBeInTheDocument();
  });

  test('the view shows one role only', async () => {
    openMembers('user');
    await userEvent.click(screen.getByRole('radio', { name: /^Trials/ }));

    expect(screen.getByText('Tim Trial')).toBeInTheDocument();
    expect(screen.queryByText('Ben Berg')).toBeNull();
  });
});

describe('group page: join requests', () => {
  const openRequests = async () => {
    page.members = [...page.members, RITA];
    openMembers('admin');
    await click('Prüfen');
    await click('Bearbeiten');
  };

  test.each([
    ['Akzeptieren', 'user'],
    ['Probenutzer', 'trial'],
  ])('"%s" lets the person in as %s', async (action, newRole) => {
    await openRequests();
    await userEvent.click(await screen.findByRole('menuitem', { name: action }));

    expect(writes.changeRole.mock.calls[0][0]).toMatchObject({ user: RITA.user, new_role: newRole });
    expect(toast.success).toHaveBeenCalledWith('Anfrage erfolgreich akzeptiert.');
  });

  test('"Ablehnen" deletes the request', async () => {
    await openRequests();
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Ablehnen' }));

    expect(writes.decline.mock.calls[0][0]).toEqual(RITA.user);
    expect(toast.success).toHaveBeenCalledWith('Anfrage erfolgreich gelöscht.');
  });

  test('once the last request is answered, all members are shown again', () => {
    openPage('/groups/g1/members?view=joinRequested', 'admin');

    expect(screen.getByRole('radio', { name: /^Alle/ })).toBeChecked();
    expect(screen.getByText('Ben Berg')).toBeInTheDocument();
  });

  test('normal members are not told about open requests', () => {
    page.members = [...page.members, RITA];
    openMembers('user');

    expect(screen.queryByText('Rita Request')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Prüfen' })).toBeNull();
  });
});

describe('group page: overview', () => {
  test('leaving asks first, then goes back to the list', async () => {
    openOverview('user');
    await click('Gruppe verlassen');

    expect(writes.leave.mock.calls[0][0]).toMatchObject({ group: { id: 'g1' }, user: { id: 'me' } });
    expect(await screen.findByText('Gruppenliste')).toBeInTheDocument();
  });

  test('the only admin cannot leave', () => {
    page.members = [member('me', 'Ich', 'admin'), BEN];
    openOverview('admin');

    expect(screen.getByText(/Du bist der einzige Admin/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Gruppe verlassen' })).toBeNull();
  });

  test('group admins add members, invite guests and edit the group', async () => {
    dialogs.selectMultipleUser.mockResolvedValue([{ id: 'new', name: 'Neu' }]);
    dialogs.open.mockResolvedValue({ id: 'g1' });
    openOverview('admin');

    expect(screen.getByText('Gast-Einladungen')).toBeInTheDocument();
    await click('Mitglieder hinzufügen');
    expect(dialogs.selectMultipleUser).toHaveBeenCalledWith(['me', 'anna', 'ben', 'caro', 'tim']);
    expect(writes.add.mock.calls[0][0]).toEqual({ newUsers: [{ id: 'new', name: 'Neu' }] });

    await click('Gruppe bearbeiten');
    expect(toast.success).toHaveBeenLastCalledWith('Gruppe wurde erfolgreich bearbeitet.');
  });

  test('strangers see the group but not its members', () => {
    openOverview(null, { access: 'request', parent_group: 'club' });

    expect(screen.getByText('Untergruppe von Roundnet Club')).toBeInTheDocument();
    expect(screen.getByText('Auf Anfrage')).toBeInTheDocument();
    expect(screen.getByText('Tritt der Gruppe bei, um die Mitglieder zu sehen.')).toBeInTheDocument();
    expect(screen.queryByText('Ben Berg')).toBeNull();
  });

  test('platform admins manage a hidden group without being a member', () => {
    page.isPlatformAdmin = true;
    openOverview(null, { access: 'hidden' });

    expect(within(screen.getByRole('main')).getByText('Versteckt')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Gruppe bearbeiten' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Mitglieder verwalten' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Mitglieder hinzufügen' })).toBeNull();
  });

  test('says so when the members cannot be loaded', () => {
    page.membersError = new Error('offline');
    openOverview('user');

    expect(screen.getByText('Benutzer konnten nicht geladen werden.')).toBeInTheDocument();
  });

  test('says so when the group does not exist', () => {
    page.group = null;
    render(
      <MemoryRouter>
        <PublicGroupInformation />
      </MemoryRouter>
    );

    expect(screen.getByText('Gruppe nicht gefunden')).toBeInTheDocument();
  });
});
