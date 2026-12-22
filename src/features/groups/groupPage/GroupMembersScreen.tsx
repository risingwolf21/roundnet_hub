import { Button } from '@/components/ui/button';
import { GroupWithMyRole } from '@/types/supabaseTypes';
import { UserMinus } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router';
import { AddMembersButton } from './AddMembersButton';
import { MembersByRole, splitByRole, useGroupRights } from './groupMembers';
import { GroupPageFrame } from './GroupPageFrame';
import { MembersGate } from './GroupPageStates';
import { GroupScreenProps } from './GroupScreenProps';
import { MemberRow, MemberSelection } from './MemberRow';
import { MembersToolbar, MemberView, useViewOptions } from './MembersToolbar';
import { OpenRequestsAlert } from './OpenRequestsAlert';
import { MemberActions, useMemberActions } from './useMemberActions';

/** All members of a group, with a filter by role, a search and (for admins) removing several at once. */
export const GroupMembersScreen = ({ group, membersQuery, onRefresh }: GroupScreenProps) => {
  const { t } = useTranslation();
  const [searchParams] = useSearchParams();
  const { isGroupAdmin, canManage } = useGroupRights(group);
  const actions = useMemberActions(group);

  const [chosenView, setChosenView] = useState<MemberView>(
    searchParams.get('view') === 'joinRequested' ? 'joinRequested' : 'all'
  );
  const [search, setSearch] = useState('');
  // null while the admin isn't selecting members.
  const [selectedUsers, setSelectedUsers] = useState<User[] | null>(null);

  const people = membersQuery.data ?? [];
  const byRole = splitByRole(people);
  const requestCount = byRole.joinRequested.length;

  // A view disappears once it is empty, e.g. after the last request was answered.
  const viewOptions = useViewOptions(byRole, canManage);
  const view = viewOptions.some((option) => option.value === chosenView) ? chosenView : 'all';

  const toggleSelected = (user: User) => {
    if (!selectedUsers) return;
    const others = selectedUsers.filter((selected) => selected.id !== user.id);
    const wasSelected = others.length < selectedUsers.length;
    setSelectedUsers(wasSelected ? others : [...selectedUsers, user]);
  };

  const removeSelected = (users: User[]) =>
    actions.removeMembers(users, t('groups.removeSelectedConfirm', { count: users.length }), () =>
      setSelectedUsers(null)
    );

  return (
    <GroupPageFrame
      title={t('groups.membersTitle', { group: group.name })}
      onRefresh={onRefresh}
      footerCoversContent={selectedUsers !== null}
      footer={
        <>
          {selectedUsers && (
            <RemoveSelectedBar
              count={selectedUsers.length}
              isRemoving={actions.isRemoving}
              onRemove={() => removeSelected(selectedUsers)}
            />
          )}
          {!selectedUsers && isGroupAdmin && <AddMembersButton people={people} onAdd={actions.addMembers} />}
        </>
      }
    >
      {canManage && requestCount > 0 && view !== 'joinRequested' && (
        <OpenRequestsAlert count={requestCount} onReview={() => setChosenView('joinRequested')} />
      )}
      <MembersGate group={group} membersQuery={membersQuery}>
        <MembersToolbar
          viewOptions={viewOptions}
          view={view}
          onViewChange={setChosenView}
          peopleCount={people.length}
          search={search}
          onSearchChange={setSearch}
          canSelect={canManage}
          isSelecting={selectedUsers !== null}
          onSelectingChange={(isSelecting) => setSelectedUsers(isSelecting ? [] : null)}
        />
        <MemberSections
          group={group}
          byRole={byRole}
          view={view}
          search={search}
          actions={actions}
          selection={selectedUsers ? { selectedUsers, toggle: toggleSelected } : undefined}
        />
      </MembersGate>
    </GroupPageFrame>
  );
};

/** The people who match the view and the search, under one heading per role. */
const MemberSections = ({
  group,
  byRole,
  view,
  search,
  actions,
  selection,
}: {
  group: GroupWithMyRole;
  byRole: MembersByRole;
  view: MemberView;
  search: string;
  actions: MemberActions;
  selection?: MemberSelection;
}) => {
  const { t } = useTranslation();
  const { canManage } = useGroupRights(group);

  const query = search.trim().toLowerCase();
  // Only admins see e-mail addresses, so only they can search by them.
  const matchesSearch = ({ user }: GroupUsers) =>
    user.name.toLowerCase().includes(query) || (canManage && user.email.toLowerCase().includes(query));

  const titles: Record<GroupRole, string> = {
    joinRequested: t('groups.joinRequest'),
    admin: t('groups.admins'),
    user: t('groups.members'),
    trial: t('groups.trial'),
  };
  const shownRoles: GroupRole[] = view === 'all' ? ['admin', 'user', 'trial'] : [view];
  const sections = shownRoles
    .map((role) => ({ role, people: byRole[role].filter(matchesSearch) }))
    .filter((section) => section.people.length > 0);

  if (query && sections.length === 0) {
    return <p className="py-6 text-center text-sm text-muted-foreground">{t('groups.noMembersFound')}</p>;
  }
  return sections.map(({ role, people }) => (
    <section key={role} className="flex flex-col gap-2">
      <div className="flex items-center gap-2 px-1 pt-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        <span>{titles[role]}</span>
        <span className="font-normal">· {people.length}</span>
      </div>
      {people.map((member) => (
        <MemberRow key={member.user.id} group={group} member={member} actions={actions} selection={selection} />
      ))}
    </section>
  ));
};

const RemoveSelectedBar = ({
  count,
  isRemoving,
  onRemove,
}: {
  count: number;
  isRemoving: boolean;
  onRemove: () => void;
}) => {
  const { t } = useTranslation();

  return (
    <div className="fixed inset-x-0 bottom-[var(--tab-bar,0px)] z-50 flex items-center justify-between gap-3 border-t bg-background p-4 pl-[calc(1rem+env(safe-area-inset-left))] pr-[calc(1rem+env(safe-area-inset-right))] pb-[calc(1rem+max(0px,env(safe-area-inset-bottom)_-_var(--tab-bar,0px)))]">
      <span className="text-sm font-medium">{t('groups.selectedCount', { count })}</span>
      <Button variant="destructive" disabled={count === 0 || isRemoving} onClick={onRemove}>
        <UserMinus />
        {t('groups.remove')}
      </Button>
    </div>
  );
};
