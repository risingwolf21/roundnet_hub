import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Item, ItemActions, ItemContent, ItemDescription, ItemMedia, ItemTitle } from '@/components/ui/item';
import { useDialogs } from '@/contexts/DialogsProvider';
import { useGrants } from '@/features/auth/GrantsContext';
import { TrialMemberBadges } from '@/features/trials/TrialMemberParts';
import { trialDaysLeft } from '@/features/trials/trialPeriod';
import { cn } from '@/lib/utils';
import { GroupWithMyRole } from '@/types/supabaseTypes';
import { differenceInDays } from 'date-fns';
import { CheckCircle2, Clock, ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useGroupRights } from './groupMembers';
import { JoinRequestMenu } from './JoinRequestMenu';
import { MemberMenu } from './MemberMenu';
import { MemberActions } from './useMemberActions';

// Someone who hasn't opened the app for this long is highlighted for admins.
const INACTIVE_AFTER_DAYS = 30;
// The countdown of a trial turns orange when this few days are left.
const TRIAL_ENDS_SOON_DAYS = 3;

/** Only set while the admin is selecting members: a tap then selects the row instead of opening the profile. */
export type MemberSelection = { selectedUsers: User[]; toggle: (user: User) => void };

/** One person of the group. Admins also see the e-mail address, the last activity and a menu. */
export const MemberRow = ({
  group,
  member,
  actions,
  selection,
}: {
  group: GroupWithMyRole;
  member: GroupUsers;
  actions: MemberActions;
  selection?: MemberSelection;
}) => {
  const { t } = useTranslation();
  const dialogs = useDialogs();
  const { user: currentUser } = useGrants();
  const { canManage } = useGroupRights(group);

  const { user, role } = member;
  const isMe = user.id === currentUser.id;
  const isSelected = !!selection?.selectedUsers.some((selected) => selected.id === user.id);

  const handleClick = () => {
    if (!selection) dialogs.userProfile(user.id);
    else if (canManage && !isMe && role !== 'joinRequested') selection.toggle(user);
  };

  return (
    <Item variant="outline" className={cn(isSelected && 'border-primary/50 bg-primary/5')} onClick={handleClick}>
      <ItemMedia>
        <MemberAvatar user={user} isSelected={isSelected} />
      </ItemMedia>
      <ItemContent>
        {/* Badges sit next to the name and wrap to the next line when they don't fit. */}
        <ItemTitle className="min-w-0 max-w-full flex-wrap flex gap-x-2 gap-y-1">
          <span className="min-w-0 max-w-full truncate">{user.name}</span>
          {isMe && <Badge variant="secondary">{t('groups.you')}</Badge>}
          {role === 'admin' && (
            <Badge variant="info">
              <ShieldCheck />
              {t('groups.admin')}
            </Badge>
          )}
        </ItemTitle>
        {canManage && <ItemDescription className="truncate">{user.email}</ItemDescription>}
        {canManage && user.last_seen_at && <LastActive lastSeenAt={user.last_seen_at} />}
        {role === 'trial' && (
          <div className="mt-1 flex flex-wrap gap-1.5">
            <Badge variant="secondary">{t('groups.trial')}</Badge>
            {canManage && <TrialMemberBadges groupId={group.id} userId={user.id} />}
            <TrialDaysLeftBadge startedAt={member.trial_started_at} />
          </div>
        )}
      </ItemContent>
      {canManage && !selection && !isMe && (
        <ItemActions onClick={(event) => event.stopPropagation()}>
          {role === 'joinRequested' ? (
            <JoinRequestMenu group={group} user={user} />
          ) : (
            <MemberMenu group={group} member={member} actions={actions} />
          )}
        </ItemActions>
      )}
    </Item>
  );
};

const MemberAvatar = ({ user, isSelected }: { user: User; isSelected: boolean }) => (
  <Avatar>
    {isSelected ? (
      <div className="flex size-full items-center justify-center rounded-full bg-primary/10 text-primary">
        <CheckCircle2 className="size-6" />
      </div>
    ) : (
      <>
        <AvatarImage src={user.avatarUrl || undefined} alt={user.name || undefined} />
        <AvatarFallback>{user.name ? user.name[0] : 'U'}</AvatarFallback>
      </>
    )}
  </Avatar>
);

/** On its own line, so that a long e-mail address can't push it out. */
const LastActive = ({ lastSeenAt }: { lastSeenAt: string }) => {
  const { t } = useTranslation();
  const isInactive = differenceInDays(new Date(), new Date(lastSeenAt)) > INACTIVE_AFTER_DAYS;

  return (
    <span className={cn('flex items-center gap-1 text-xs', isInactive ? 'text-warning' : 'text-muted-foreground')}>
      <Clock className="size-3 shrink-0" />
      {t('user.lastActive', { date: new Date(lastSeenAt) })}
    </span>
  );
};

const TrialDaysLeftBadge = ({ startedAt }: { startedAt: string | null }) => {
  const { t } = useTranslation();
  // eslint-disable-next-line @eslint-react/naming-convention/use-state
  const [now] = useState(() => Date.now());
  const daysLeft = trialDaysLeft(startedAt, now);
  if (daysLeft === null) return null;

  return (
    <Badge variant={daysLeft <= TRIAL_ENDS_SOON_DAYS ? 'warning' : 'outline'}>
      {daysLeft > 0 ? t('groups.trialDaysLeft', { count: daysLeft }) : t('groups.trialExpiring')}
    </Badge>
  );
};
