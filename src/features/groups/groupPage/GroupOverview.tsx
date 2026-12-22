import { Button } from '@/components/ui/button';
import { useDialogs } from '@/contexts/DialogsProvider';
import { useGrants } from '@/features/auth/GrantsContext';
import { GuestInvitesCard } from '@/features/trials/GuestInvitesCard';
import { useIsWide } from '@/hooks/use-mobile';
import { Has } from '@/hooks/useGrants';
import { Pencil } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { toast } from 'sonner';
import { CreateOrUpdateGroupDialog } from '../dialogs/CreateOrUpdateGroupDialog';
import { AddMembersButton } from './AddMembersButton';
import { GroupHeaderCard } from './GroupHeaderCard';
import { allMembers, splitByRole, useGroupRights } from './groupMembers';
import { GroupPageFrame } from './GroupPageFrame';
import { MembersGate } from './GroupPageStates';
import { GroupScreenProps } from './GroupScreenProps';
import { LeaveGroupSection } from './LeaveGroupSection';
import { MembersCard } from './MembersCard';
import { OpenRequestsAlert } from './OpenRequestsAlert';
import { useMemberActions } from './useMemberActions';

/** The first screen of a group: what it is, who is in it, guest invites and leaving. */
export const GroupOverview = ({ group, membersQuery, onRefresh }: GroupScreenProps) => {
  const navigate = useNavigate();
  // On wide screens the group list stays visible next to the group, so there is nothing to go back to.
  const isWide = useIsWide();
  const { isGroupAdmin, isMember, canManage } = useGroupRights(group);
  const actions = useMemberActions(group);

  const people = membersQuery.data ?? [];
  const byRole = splitByRole(people);
  const requestCount = byRole.joinRequested.length;

  return (
    <GroupPageFrame
      title={group.name}
      hasBackButton={!isWide}
      appBarActions={canManage && <EditGroupButton group={group} onEdited={onRefresh} />}
      onRefresh={onRefresh}
      footer={isGroupAdmin && <AddMembersButton people={people} onAdd={actions.addMembers} />}
    >
      <GroupHeaderCard group={group} memberCount={allMembers(byRole).length} />
      {canManage && requestCount > 0 && (
        <OpenRequestsAlert
          count={requestCount}
          onReview={() => navigate(`/groups/${group.id}/members?view=joinRequested`)}
        />
      )}
      <MembersGate group={group} membersQuery={membersQuery}>
        <MembersCard group={group} byRole={byRole} actions={actions} />
      </MembersGate>
      {isGroupAdmin && (
        <Has feat="events.trials.guests">
          <GuestInvitesCard group={group} />
        </Has>
      )}
      {isMember && <LeaveGroupSection group={group} isOnlyAdmin={isGroupAdmin && byRole.admin.length <= 1} />}
    </GroupPageFrame>
  );
};

const EditGroupButton = ({ group, onEdited }: { group: Group; onEdited: () => void }) => {
  const { t } = useTranslation();
  const dialogs = useDialogs();
  const { user } = useGrants();

  const editGroup = async () => {
    const result = await dialogs.open(CreateOrUpdateGroupDialog, { user, group });
    if (result === 'closed') return;
    if (!result) {
      toast.error(t('groups.editError'));
      return;
    }
    onEdited();
    toast.success(t('groups.editSuccess'));
  };

  return (
    <Button variant="ghost" size="icon-lg" aria-label={t('groups.edit')} onClick={editGroup}>
      <Pencil />
    </Button>
  );
};
