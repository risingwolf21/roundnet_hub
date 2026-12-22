import { groupSideBar } from '@/components/list/ListParts';
import { Avatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import { useGroups } from '@/tanstack/groups';
import { GroupWithMyRole } from '@/types/supabaseTypes';
import { EyeOff, Lock, ShieldCheck, Users } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { JoinGroupButton } from '../JoinGroupButton';
import { useGroupRights } from './groupMembers';

/** Name, description and badges of the group, and the way in for people who aren't members yet. */
export const GroupHeaderCard = ({ group, memberCount }: { group: GroupWithMyRole; memberCount: number }) => {
  const { t } = useTranslation();
  const sideBar = groupSideBar(group.color);
  const myRole = group.user_group_role;

  return (
    <section
      className={cn('flex flex-col gap-3 rounded-xl border bg-card p-4', sideBar.className)}
      style={sideBar.style}
    >
      <div className="flex items-start gap-3">
        <Avatar
          className="size-12 shrink-0 items-center justify-center bg-[color:var(--group-color)]"
          style={{ '--group-color': group.color } as React.CSSProperties}
        >
          <Users className="size-6" style={{ color: 'color-mix(in srgb, var(--group-color), white 70%)' }} />
        </Avatar>
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-lg font-semibold">{group.name}</h1>
          <p className="text-sm text-muted-foreground">{group.description || t('groups.noDescription')}</p>
        </div>
      </div>
      <GroupBadges group={group} memberCount={memberCount} />
      {!myRole && <JoinGroupButton group={group} fullWidth />}
      {myRole === 'joinRequested' && <p className="text-sm text-muted-foreground">{t('groups.requestedHint')}</p>}
    </section>
  );
};

const GroupBadges = ({ group, memberCount }: { group: GroupWithMyRole; memberCount: number }) => {
  const { t } = useTranslation();
  const { canManage, canSeeMembers } = useGroupRights(group);
  const { data: allGroups = [] } = useGroups();
  const parentName = allGroups.find((other) => other.id === group.parent_group)?.name;
  const myRole = group.user_group_role;

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {myRole === 'admin' && (
        <Badge variant="info">
          <ShieldCheck />
          {t('groups.admin')}
        </Badge>
      )}
      {myRole === 'trial' && <Badge variant="secondary">{t('groups.trial')}</Badge>}
      {myRole === 'joinRequested' && <Badge variant="warning">{t('groups.requested')}</Badge>}
      {parentName && <Badge variant="outline">{t('groups.subgroupOf', { group: parentName })}</Badge>}
      {group.access === 'request' && (
        <Badge variant="secondary">
          <Lock />
          {t('groups.access.request.title')}
        </Badge>
      )}
      {canManage && group.access === 'hidden' && (
        <Badge variant="outline">
          <EyeOff />
          {t('groups.access.hidden.title')}
        </Badge>
      )}
      {canSeeMembers && (
        <span className="text-xs text-muted-foreground">{t('groups.memberCount', { count: memberCount })}</span>
      )}
    </div>
  );
};
