import { Avatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Item, ItemActions, ItemContent, ItemDescription, ItemMedia, ItemTitle } from '@/components/ui/item';
import { useGrants } from '@/features/auth/GrantsContext';
import { cn } from '@/lib/utils';
import { GroupWithMyRole } from '@/types/supabaseTypes';
import { CornerDownRight, EyeOff, Lock, ShieldCheck, Users } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { JoinGroupButton } from '../JoinGroupButton';

/** One group in the list, with the user's role in it or a button to join. */
export const GroupRow = ({
  group,
  parentName,
  openRequests,
  isSelected,
  onClick,
}: {
  group: GroupWithMyRole;
  parentName?: string;
  openRequests: number;
  isSelected: boolean;
  onClick: () => void;
}) => {
  const { t } = useTranslation();

  return (
    <Item
      variant="outline"
      aria-current={isSelected || undefined}
      className={cn(isSelected && 'bg-primary/5 ring-1 ring-primary/40')}
      onClick={onClick}
    >
      <ItemMedia variant="icon">
        <Avatar
          className="flex size-11 flex-col items-center bg-[color:var(--group-color)]"
          style={{ '--group-color': group.color } as React.CSSProperties}
        >
          <div className="flex h-full flex-row items-center">
            <Users className="size-5" style={{ color: 'color-mix(in srgb, var(--group-color), white 70%)' }} />
          </div>
        </Avatar>
      </ItemMedia>
      <ItemContent>
        <ItemTitle>{group.name}</ItemTitle>
        {parentName && (
          <div className="flex min-w-0 items-center gap-1 text-xs text-muted-foreground">
            <CornerDownRight className="size-3.5 shrink-0" />
            <span className="truncate">{t('groups.subgroupOf', { group: parentName })}</span>
          </div>
        )}
        <ItemDescription className="line-clamp-2">{group.description}</ItemDescription>
        <AccessBadges group={group} />
      </ItemContent>
      <ItemActions>
        <MyRole group={group} openRequests={openRequests} />
      </ItemActions>
    </Item>
  );
};

const AccessBadges = ({ group }: { group: GroupWithMyRole }) => {
  const { t } = useTranslation();
  const { hasPerm } = useGrants();
  const canManage = group.user_group_role === 'admin' || hasPerm(['supabase.admin', 'groups.manage.admin'], 'any');

  return (
    <div className="mt-1 flex flex-wrap items-center gap-1.5">
      {!group.user_group_role && group.access === 'request' && (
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
    </div>
  );
};

/** The user's role in the group. Normal members get no badge, because that is the usual case. */
const MyRole = ({ group, openRequests }: { group: GroupWithMyRole; openRequests: number }) => {
  const { t } = useTranslation();

  switch (group.user_group_role) {
    case null:
      return <JoinGroupButton group={group} />;
    case 'admin':
      return (
        <div className="flex flex-col items-end gap-1">
          <Badge variant="info">
            <ShieldCheck />
            {t('groups.admin')}
          </Badge>
          {openRequests > 0 && <Badge variant="warning">{t('groups.openRequests', { count: openRequests })}</Badge>}
        </div>
      );
    case 'trial':
      return <Badge variant="secondary">{t('groups.trial')}</Badge>;
    case 'joinRequested':
      return <Badge variant="warning">{t('groups.requested')}</Badge>;
    case 'user':
      return null;
  }
};
