import { ListError, ListSectionHeader, ListSkeleton } from '@/components/list/ListParts';
import { PullToRefresh } from '@/components/PullToRefresh';
import { Alert } from '@/components/ui/alert';
import { AppBar } from '@/components/ui/appbar';
import { Button } from '@/components/ui/button';
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty';
import { Input } from '@/components/ui/input';
import { useDialogs } from '@/contexts/DialogsProvider';
import { Has } from '@/hooks/useGrants';
import { queryClient } from '@/lib/queryClient';
import { authKeys } from '@/tanstack/auth';
import { useGroups, useRequestedUsersPerGroup } from '@/tanstack/groups';
import { GroupWithMyRole, isGroupMember } from '@/types/supabaseTypes';
import { Plus, SearchX, UserPlus } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { toast } from 'sonner';
import { useGrants } from '../auth/GrantsContext';
import { CreateOrUpdateGroupDialog } from './dialogs/CreateOrUpdateGroupDialog';
import { GroupRow } from './groupList/GroupRow';
import { RequestPendingSheet } from './groupList/RequestPendingSheet';

// Fewer groups fit on the screen without a search.
const SEARCH_FROM_MORE_THAN = 8;

/**
 * All groups the user can see: their own ones, the ones they asked to join, and the rest.
 * `selectedId` marks the group open next to the list on wide screens.
 */
const PublicGroupList = ({ selectedId }: { selectedId?: string }) => {
  const { t } = useTranslation();
  const { user } = useGrants();
  const { data: groups = [], error, isLoading, refetch: refetchGroups } = useGroups();
  const { refetch: refetchRequests } = useRequestedUsersPerGroup(user);

  const refresh = () => {
    refetchGroups();
    refetchRequests();
    queryClient.invalidateQueries({ queryKey: authKeys.currentUserGrants(user.id) });
  };

  return (
    <div>
      <AppBar
        className="!border-b !shadow-sm"
        title={t('navigation.groups')}
        primaryAction="default"
        user={user}
        actions={
          <Has perm={['supabase.admin', 'groups.manage.admin']} any>
            <CreateGroupButton onCreated={refetchGroups} />
          </Has>
        }
      />
      <main className="flex-1 size-full pb-safe-bottom">
        <PullToRefresh onRefresh={refresh}>
          <div
            className="flex flex-col gap-2 p-2"
            style={{ paddingBottom: 'calc(6rem + env(safe-area-inset-bottom))' }}
          >
            {isLoading && <ListSkeleton rows={5} />}
            {!isLoading && error && (
              <ListError
                title={t('groups.loadError')}
                description={t('groups.loadErrorDescription')}
                retryLabel={t('challenge.list.retry')}
                onRetry={() => refetchGroups()}
              />
            )}
            {!isLoading && !error && <GroupSections groups={groups} selectedId={selectedId} />}
          </div>
        </PullToRefresh>
      </main>
    </div>
  );
};

const CreateGroupButton = ({ onCreated }: { onCreated: () => void }) => {
  const { t } = useTranslation();
  const dialogs = useDialogs();
  const { user } = useGrants();

  const createGroup = async () => {
    const result = await dialogs.open(CreateOrUpdateGroupDialog, { user });
    if (result === 'closed') return;
    if (!result) {
      toast.error(t('groups.createError'));
      return;
    }
    onCreated();
    toast.success(t('groups.createSuccess'));
  };

  return (
    <Button variant="ghost" size="icon-lg" aria-label={t('groups.create')} onClick={createGroup}>
      <Plus />
    </Button>
  );
};

/** The loaded list: a hint about open requests, the search, and one section per relation to the group. */
const GroupSections = ({ groups, selectedId }: { groups: GroupWithMyRole[]; selectedId?: string }) => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { user } = useGrants();
  const { data: joinRequests = [] } = useRequestedUsersPerGroup(user);
  const [search, setSearch] = useState('');
  const [explainedGroup, setExplainedGroup] = useState<Group | null>(null);

  const shownGroups = groups
    .filter((group) => matchesSearch(group, search))
    .sort((a, b) => a.name.localeCompare(b.name));
  const sections = [
    { title: t('groups.myGroups'), groups: shownGroups.filter(isGroupMember) },
    {
      title: t('groups.pendingGroups'),
      groups: shownGroups.filter((group) => group.user_group_role === 'joinRequested'),
    },
    { title: t('groups.discover'), groups: shownGroups.filter((group) => !group.user_group_role) },
  ];

  /** The requests the user can answer: only those of groups they are an admin of. */
  const openRequestsOf = (group: GroupWithMyRole) =>
    group.user_group_role === 'admin' ? joinRequests.filter((request) => request.group === group.id).length : 0;
  const openRequests = groups.reduce((sum, group) => sum + openRequestsOf(group), 0);

  // The page of a group you only asked to join has nothing to show yet, so a sheet explains where the request stands.
  const openGroup = (group: GroupWithMyRole) =>
    group.user_group_role === 'joinRequested' ? setExplainedGroup(group) : navigate(`/groups/${group.id}`);

  return (
    <>
      {openRequests > 0 && (
        <Alert variant="warning">
          <UserPlus />
          <span>{t('groups.openRequestsAlert', { count: openRequests })}</span>
        </Alert>
      )}
      {groups.length > SEARCH_FROM_MORE_THAN && (
        <Input
          type="search"
          className="h-10"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder={t('common.searchPlaceholder')}
          aria-label={t('common.searchPlaceholder')}
        />
      )}
      {shownGroups.length === 0 && <NoGroups />}
      {sections
        .filter((section) => section.groups.length > 0)
        .map((section) => (
          <section key={section.title} className="flex flex-col gap-2">
            <ListSectionHeader title={section.title} count={section.groups.length} />
            {section.groups.map((group) => (
              <GroupRow
                key={group.id}
                group={group}
                parentName={groups.find((other) => other.id === group.parent_group)?.name}
                openRequests={openRequestsOf(group)}
                isSelected={group.id === selectedId}
                onClick={() => openGroup(group)}
              />
            ))}
          </section>
        ))}
      <RequestPendingSheet group={explainedGroup} onClose={() => setExplainedGroup(null)} />
    </>
  );
};

const matchesSearch = (group: Group, search: string) => {
  const query = search.trim().toLowerCase();
  return group.name.toLowerCase().includes(query) || !!group.description?.toLowerCase().includes(query);
};

const NoGroups = () => {
  const { t } = useTranslation();
  return (
    <Empty className="mt-12">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <SearchX />
        </EmptyMedia>
        <EmptyTitle>{t('groups.empty')}</EmptyTitle>
        <EmptyDescription>{t('groups.emptyDescription')}</EmptyDescription>
      </EmptyHeader>
    </Empty>
  );
};

export default PublicGroupList;
