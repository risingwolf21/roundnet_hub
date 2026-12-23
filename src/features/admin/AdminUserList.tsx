import { SegmentedControl } from '@/components/list/ListParts';
import { PullToRefresh } from '@/components/PullToRefresh';
import { AppBar } from '@/components/ui/appbar';
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty';
import { useDialogs } from '@/contexts/DialogsProvider';
import { useIsWide } from '@/hooks/use-mobile';
import type { PushDevice, UserEdited } from '@/repository/AdminUsersRepository';
import { useAdminPushDevices, useAllUsersAsAdmin, useUpdateUserMutation } from '@/tanstack/admin';
import type { UserWithGroups } from '@/types/supabaseTypes';
import { UserPen } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { useGrants } from '../auth/GrantsContext';
import EditUserDialog, { EditUserForm } from './dialogs/EditUserDialog';
import { UserRow } from './users/UserRow';
import { UserTable } from './users/UserTable';

type UserView = 'all' | 'noGroup' | 'noPush';

/**
 * All users with search and filters. Phones show rows and edit a user in a dialog; wide screens show a table
 * and edit the user in a panel next to it.
 */
const AdminUserList = () => {
  const { t } = useTranslation();
  const { user: currentUser } = useGrants();
  const dialogs = useDialogs();
  const isWide = useIsWide();
  const [search, setSearch] = useState('');
  const [view, setView] = useState<UserView>('all');
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);

  const { data: users = [], isLoading, refetch } = useAllUsersAsAdmin();
  const { data: pushDevices, refetch: refetchPushDevices } = useAdminPushDevices();
  const saveUser = useSaveUser();

  /** Undefined while the push data is loading or failed: then no push badges and no "no push" view are shown. */
  const devicesOf = pushDevices && ((user: UserWithGroups) => pushDevices.filter((device) => device.user === user.id));
  const usersOfView: Record<UserView, UserWithGroups[]> = {
    all: users,
    noGroup: users.filter((user) => user.groups.length === 0),
    noPush: devicesOf ? users.filter((user) => devicesOf(user).length === 0) : [],
  };
  const visibleUsers = usersOfView[view].filter((user) => matchesSearch(user, search));
  const selectedUser = isWide ? users.find((user) => user.id === selectedUserId) : undefined;

  const editInDialog = async (user: UserWithGroups) => {
    const result = await dialogs.open(EditUserDialog, { user, pushDevices: devicesOf?.(user) });
    if (result) saveUser(result);
  };

  const list = (
    <div className="min-h-screen bg-background text-foreground">
      <AppBar
        className="!border-b !shadow-sm"
        primaryAction="back"
        navigateBackPath="/admin"
        showSearch
        searchValue={search}
        onSearchChange={setSearch}
        user={currentUser}
      />
      <main className="flex-1 size-full pb-safe-bottom">
        <div className="px-4 pt-3">
          <SegmentedControl<UserView>
            ariaLabel={t('admin.users.viewLabel')}
            value={view}
            onChange={setView}
            options={[
              { value: 'all', label: t('admin.users.viewAll') },
              { value: 'noGroup', label: t('admin.users.viewNoGroup'), count: usersOfView.noGroup.length },
              ...(devicesOf
                ? [{ value: 'noPush' as const, label: t('admin.users.viewNoPush'), count: usersOfView.noPush.length }]
                : []),
            ]}
          />
        </div>
        <PullToRefresh onRefresh={() => Promise.all([refetch(), refetchPushDevices()])}>
          <div>
            {!isLoading && visibleUsers.length === 0 && (
              <Empty className="mt-8">
                <EmptyHeader>
                  <EmptyTitle>{t('admin.users.viewEmpty')}</EmptyTitle>
                </EmptyHeader>
              </Empty>
            )}
            {isWide ? (
              <UserTable
                users={visibleUsers}
                devicesOf={devicesOf}
                selectedUserId={selectedUser?.id}
                onSelect={(user) => setSelectedUserId(user.id)}
              />
            ) : (
              visibleUsers.map((user) => (
                <UserRow key={user.id} user={user} devices={devicesOf?.(user)} onClick={() => editInDialog(user)} />
              ))
            )}
          </div>
        </PullToRefresh>
      </main>
    </div>
  );

  if (!isWide) return list;

  // Wide screens: the table grows up to 64rem, the edit panel on the right takes all the rest.
  return (
    <div className="flex h-svh">
      <div className="w-full min-w-0 max-w-[64rem] overflow-y-auto">{list}</div>
      <aside className="flex min-w-[26rem] flex-1 flex-col overflow-y-auto border-l bg-muted/30">
        {selectedUser ? (
          <EditPanel user={selectedUser} devices={devicesOf?.(selectedUser)} onSave={saveUser} />
        ) : (
          <NoUserSelected />
        )}
      </aside>
    </div>
  );

  // return (
  //   <Layout
  //     appBarContent={
  //       <Search sx={{ flexGrow: 1 }}>
  //         <SearchIconWrapper>
  //           <SearchIcon />
  //         </SearchIconWrapper>
  //         <div>
  //           <StyledInputBase
  //             sx={{ width: '100% !important' }}
  //             placeholder="Suche nach einem Nutzer"
  //             inputProps={{ 'aria-label': 'search' }}
  //             value={searchString}
  //             onChange={(e: { target: { value: React.SetStateAction<string> } }) => setSearchString(e.target.value)}
  //           />
  //         </div>
  //       </Search>
  //     }
  //   >
  //     {isLoading && <LinearProgress style={{ position: 'fixed', left: 0, right: 0, top: 56 }} />}

  //     <List sx={{ width: '100%', pb: 'calc(56px + env(safe-area-inset-bottom))' }}>
  //       {users &&
  //         users
  //           .filter(
  //             (x: UserWithGroups) =>
  //               searchString === '' ||
  //               x.displayName?.toLowerCase().includes(searchString.toLowerCase()) ||
  //               x.email?.toLowerCase().includes(searchString.toLowerCase()) ||
  //               x.name?.toLowerCase().includes(searchString.toLowerCase())
  //           )
  //           .map((user) => <AdminUserItem key={'user' + user.id} user={user} onEditClick={() => editUser(user)} />)}
  //     </List>
  //     {currentUser && (
  //       <EditUserDialog
  //         open={editUserOpen}
  //         user={currentUser}
  //         handleClose={() => setEditUserOpen(false)}
  //         deleteUser={deleteUser}
  //         onUserEditFinished={onUserEditFinished}
  //       />
  //     )}
  //   </Layout>
  // );
};

const useSaveUser = () => {
  const { t } = useTranslation();
  const updateUser = useUpdateUserMutation();
  return (update: UserEdited) =>
    updateUser.mutate(
      { update },
      {
        onSuccess: () => toast.success(t('admin.users.updateSuccess')),
        onError: (error) => toast.error(t('admin.users.updateError', { error: error.message })),
      }
    );
};

const matchesSearch = (user: UserWithGroups, search: string) => {
  if (search === '') return true;
  const term = search.toLowerCase();
  return [user.displayName, user.email, user.name].some((text) => text?.toLowerCase().includes(term));
};

const EditPanel = ({
  user,
  devices,
  onSave,
}: {
  user: UserWithGroups;
  devices: PushDevice[] | undefined;
  onSave: (update: UserEdited) => void;
}) => {
  const { t } = useTranslation();
  return (
    <div>
      <AppBar className="!border-b !shadow-sm" title={t('admin.users.edit')} primaryAction={null} />
      <div className="mx-auto w-full max-w-2xl p-4 pb-safe-bottom">
        {/* The key resets the fields when another user is selected. */}
        <EditUserForm key={user.id} user={user} pushDevices={devices} onSave={onSave} />
      </div>
    </div>
  );
};

const NoUserSelected = () => {
  const { t } = useTranslation();
  return (
    <Empty className="m-auto">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <UserPen />
        </EmptyMedia>
        <EmptyTitle>{t('admin.users.noneSelected')}</EmptyTitle>
        <EmptyDescription>{t('admin.users.noneSelectedDescription')}</EmptyDescription>
      </EmptyHeader>
    </Empty>
  );
};

export default AdminUserList;
