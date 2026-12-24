import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import type { PushDevice } from '@/repository/AdminUsersRepository';
import type { UserWithGroups } from '@/types/supabaseTypes';
import { Bell, BellOff, Users } from 'lucide-react';
import { useTranslation } from 'react-i18next';

export const UserAvatar = ({ user, className }: { user: UserWithGroups; className?: string }) => (
  <Avatar className={className}>
    <AvatarImage src={user.avatarUrl || undefined} alt={user.name || undefined} />
    <AvatarFallback>{user.name ? user.name[0] : 'U'}</AvatarFallback>
  </Avatar>
);

/** On how many devices the user gets pushes; a warning if on none. */
export const PushBadge = ({ devices }: { devices: PushDevice[] }) => {
  const { t } = useTranslation();
  if (devices.length === 0) {
    return (
      <Badge variant="warning">
        <BellOff />
        {t('admin.users.noPush')}
      </Badge>
    );
  }
  return (
    <Badge variant="secondary">
      <Bell />
      {t('admin.users.pushDevices', { count: devices.length })}
    </Badge>
  );
};

export const NoGroupBadge = () => {
  const { t } = useTranslation();
  return (
    <Badge variant="warning">
      <Users />
      {t('admin.users.noGroup')}
    </Badge>
  );
};
