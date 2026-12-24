import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { visibleColor } from '@/features/groups/groupColor';
import { cn } from '@/lib/utils';
import type { PushDevice } from '@/repository/AdminUsersRepository';
import type { UserWithGroups } from '@/types/supabaseTypes';
import { useTranslation } from 'react-i18next';
import { NoGroupBadge, PushBadge, UserAvatar } from './UserParts';

/** The users as a table on wide screens. Without `devicesOf` the push status is not known and not shown. */
export const UserTable = ({
  users,
  devicesOf,
  selectedUserId,
  onSelect,
}: {
  users: UserWithGroups[];
  devicesOf: ((user: UserWithGroups) => PushDevice[]) | undefined;
  selectedUserId: string | undefined;
  onSelect: (user: UserWithGroups) => void;
}) => {
  const { t } = useTranslation();
  return (
    <div className="p-4">
      <Table className="overflow-hidden rounded-xl border bg-card">
        <TableHeader>
          <TableRow className="bg-muted/40 hover:bg-muted/40">
            <TableHead className="pl-4">{t('admin.users.columnName')}</TableHead>
            <TableHead>{t('navigation.groups')}</TableHead>
            <TableHead>{t('admin.users.columnActivity')}</TableHead>
            {devicesOf && <TableHead>{t('admin.users.pushSection')}</TableHead>}
          </TableRow>
        </TableHeader>
        <TableBody>
          {users.map((user) => (
            <UserTableRow
              key={user.id}
              user={user}
              devices={devicesOf?.(user)}
              selected={user.id === selectedUserId}
              onClick={() => onSelect(user)}
            />
          ))}
        </TableBody>
      </Table>
    </div>
  );
};

const UserTableRow = ({
  user,
  devices,
  selected,
  onClick,
}: {
  user: UserWithGroups;
  devices: PushDevice[] | undefined;
  selected: boolean;
  onClick: () => void;
}) => {
  const { t } = useTranslation();
  return (
    <TableRow
      aria-selected={selected}
      onClick={onClick}
      className={cn(
        'cursor-pointer',
        selected && 'bg-primary/5 shadow-[inset_4px_0_0_var(--primary)] hover:bg-primary/5'
      )}
    >
      <TableCell className="pl-4">
        <div className="flex items-center gap-3">
          <UserAvatar user={user} />
          <div className="min-w-0">
            {/* The button makes the row reachable by keyboard; the row handles the click. */}
            <button type="button" className="block max-w-64 truncate text-left font-medium">
              {user.name}
            </button>
            <div className="max-w-64 truncate text-xs text-muted-foreground">{user.email}</div>
          </div>
        </div>
      </TableCell>
      <TableCell>
        <div className="flex max-w-80 flex-wrap gap-1">
          {user.groups.length === 0 && <NoGroupBadge />}
          {user.groups.map((group) => (
            <Badge key={group.id} variant="outline">
              <span className="size-2 shrink-0 rounded-full" style={{ backgroundColor: visibleColor(group.color) }} />
              {group.name}
            </Badge>
          ))}
        </div>
      </TableCell>
      <TableCell className="text-muted-foreground">
        {user.last_seen_at && t('user.lastActive', { date: new Date(user.last_seen_at) })}
      </TableCell>
      {devices && (
        <TableCell>
          <PushBadge devices={devices} />
        </TableCell>
      )}
    </TableRow>
  );
};
