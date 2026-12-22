import { useGrants } from '@/features/auth/GrantsContext';
import { GroupWithMyRole, isGroupMember } from '@/types/supabaseTypes';

export type MembersByRole = Record<GroupRole, GroupUsers[]>;

/** Splits the people of a group by role, each part sorted by name. */
export const splitByRole = (people: GroupUsers[]): MembersByRole => {
  const sorted = [...people].sort((a, b) => a.user.name.localeCompare(b.user.name));
  const withRole = (role: GroupRole) => sorted.filter((person) => person.role === role);
  return {
    admin: withRole('admin'),
    user: withRole('user'),
    trial: withRole('trial'),
    joinRequested: withRole('joinRequested'),
  };
};

/** Everyone who is in the group; someone who only asked to join is not. */
export const allMembers = (byRole: MembersByRole) => [...byRole.admin, ...byRole.user, ...byRole.trial];

/** What the user may see and do in the group. Mirrors the row-level policies of the database. */
export const useGroupRights = (group: GroupWithMyRole) => {
  const { hasPerm } = useGrants();
  const isPlatformAdmin = hasPerm('supabase.admin');
  const isGroupAdmin = group.user_group_role === 'admin';
  const isMember = isGroupMember(group);

  return {
    isGroupAdmin,
    isMember,
    canManage: isGroupAdmin || isPlatformAdmin,
    canSeeMembers: isMember || isPlatformAdmin,
  };
};
