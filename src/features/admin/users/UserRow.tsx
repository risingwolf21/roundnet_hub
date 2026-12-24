import { Item, ItemActions, ItemContent, ItemMedia } from '@/components/ui/item';
import type { PushDevice } from '@/repository/AdminUsersRepository';
import type { UserWithGroups } from '@/types/supabaseTypes';
import { ChevronRight } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { NoGroupBadge, PushBadge, UserAvatar } from './UserParts';

/** One user in the list on phones. Without `devices` the push status is not known and not shown. */
export const UserRow = ({
  user,
  devices,
  onClick,
}: {
  user: UserWithGroups;
  devices: PushDevice[] | undefined;
  onClick: () => void;
}) => {
  const { t } = useTranslation();
  const hasNoGroup = user.groups.length === 0;
  return (
    <Item onClick={onClick}>
      <ItemMedia>
        <UserAvatar user={user} className="mr-2" />
      </ItemMedia>
      <ItemContent>
        <div>
          <div>{user.name}</div>
          <div className="text-xs text-muted-foreground">{user.email}</div>
          {user.last_seen_at && (
            <div className="text-xs text-muted-foreground">
              {t('user.lastActive', { date: new Date(user.last_seen_at) })}
            </div>
          )}
          {(devices || hasNoGroup) && (
            <div className="mt-1 flex flex-wrap gap-1">
              {devices && <PushBadge devices={devices} />}
              {hasNoGroup && <NoGroupBadge />}
            </div>
          )}
        </div>
      </ItemContent>
      <ItemActions>
        <ChevronRight />
      </ItemActions>
    </Item>
  );
};
