import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { FormSection } from '@/features/events/dialogs/EventFormParts';
import { GroupWithMyRole } from '@/types/supabaseTypes';
import { ChevronRight, Users } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { allMembers, MembersByRole, useGroupRights } from './groupMembers';
import { MemberRow } from './MemberRow';
import { MemberActions } from './useMemberActions';

// Up to this many members are all shown on the overview. Larger groups show only the first few there;
// the rest is on the members screen.
const SHOW_ALL_UP_TO = 8;
const PREVIEW_COUNT = 5;

/** The members on the group overview, with a link to the full list. */
export const MembersCard = ({
  group,
  byRole,
  actions,
}: {
  group: GroupWithMyRole;
  byRole: MembersByRole;
  actions: MemberActions;
}) => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { canManage } = useGroupRights(group);

  const members = allMembers(byRole);
  const isPreview = members.length > SHOW_ALL_UP_TO;
  const shownMembers = isPreview ? members.slice(0, PREVIEW_COUNT) : members;
  const adminCount = byRole.admin.length;
  const trialCount = byRole.trial.length;

  return (
    <FormSection icon={Users} title={t('groups.members')}>
      {(adminCount > 0 || trialCount > 0) && (
        <div className="-mt-2 flex flex-wrap gap-1.5">
          {adminCount > 0 && <Badge variant="secondary">{t('groups.adminCount', { count: adminCount })}</Badge>}
          {trialCount > 0 && <Badge variant="secondary">{t('groups.trialCount', { count: trialCount })}</Badge>}
        </div>
      )}
      {shownMembers.length > 0 && (
        <div className="flex flex-col gap-2">
          {shownMembers.map((member) => (
            <MemberRow key={member.user.id} group={group} member={member} actions={actions} />
          ))}
        </div>
      )}
      {(canManage || isPreview) && (
        <Button variant="outline" className="w-full" onClick={() => navigate(`/groups/${group.id}/members`)}>
          {isPreview ? t('groups.showAllMembers', { count: members.length }) : t('groups.manageMembers')}
          <ChevronRight />
        </Button>
      )}
    </FormSection>
  );
};
