import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useDialogs } from '@/contexts/DialogsProvider';
import { TrialLimitDialog } from '@/features/trials/TrialMemberParts';
import { Has } from '@/hooks/useGrants';
import {
  CalendarCheck,
  CircleFadingArrowUp,
  MoreVertical,
  ShieldCheck,
  ShieldOff,
  UserMinus,
  Users,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { MemberActions } from './useMemberActions';

/** What an admin can do with a member: change the role, limit a trial, remove. */
export const MemberMenu = ({
  group,
  member,
  actions,
}: {
  group: Group;
  member: GroupUsers;
  actions: MemberActions;
}) => {
  const { t } = useTranslation();
  const dialogs = useDialogs();
  const { user, role } = member;
  const { name } = user;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button variant="ghost" size="icon-lg" aria-label={t('groups.memberActions', { name })}>
            <MoreVertical />
          </Button>
        }
      />
      <DropdownMenuContent align="end">
        {role === 'admin' && (
          <DropdownMenuItem onClick={() => actions.changeRole(user, 'user', t('groups.confirmDemote', { name }))}>
            <ShieldOff className="size-4" />
            {t('groups.removeAdmin')}
          </DropdownMenuItem>
        )}
        {role === 'user' && (
          <>
            <DropdownMenuItem onClick={() => actions.changeRole(user, 'admin', t('groups.confirmPromote', { name }))}>
              <ShieldCheck className="size-4" />
              {t('groups.makeAdmin')}
            </DropdownMenuItem>
            <Has feat="events.trials">
              <DropdownMenuItem onClick={() => actions.changeRole(user, 'trial', t('groups.confirmTrial', { name }))}>
                <Users className="size-4" />
                {t('groups.makeTrial')}
              </DropdownMenuItem>
            </Has>
          </>
        )}
        {role === 'trial' && (
          <>
            <DropdownMenuItem onClick={() => actions.changeRole(user, 'user', t('groups.confirmAcceptTrial'))}>
              <CircleFadingArrowUp className="size-4" />
              {t('groups.acceptTrialMember')}
            </DropdownMenuItem>
            <DropdownMenuItem
              onClick={() => dialogs.open(TrialLimitDialog, { groupId: group.id, userId: user.id, name })}
            >
              <CalendarCheck className="size-4" />
              {t('trials.member.limitAction')}
            </DropdownMenuItem>
          </>
        )}
        <DropdownMenuSeparator />
        <DropdownMenuItem
          variant="destructive"
          onClick={() => actions.removeMembers([user], t('groups.confirmRemove', { name }))}
        >
          <UserMinus className="size-4" />
          {t('groups.remove')}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
};
