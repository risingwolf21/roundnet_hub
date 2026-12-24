import { supabase } from '@/lib/supabase';
import { GroupWithMyRole } from '@/types/supabaseTypes';
import { PostgrestSingleResponse } from '@supabase/supabase-js';
import { Tables, TablesInsert, TablesUpdate } from '../types/supabase-generated.types';

export const fetchGroupUsers = (groupId: string) =>
  supabase.from('group_user_mapping').select('*, user: user(*)').eq('group', groupId);

export const GroupsRepository = {
  async upsertGroup(group: TablesInsert<'event_group'>): Promise<PostgrestSingleResponse<Tables<'event_group'>>> {
    return supabase.from('event_group').upsert(group).select('*').single().throwOnError();
  },

  async addUserToGroup(
    group: string,
    user: string,
    role: 'user' | 'admin' | 'joinRequested'
  ): Promise<PostgrestSingleResponse<null>> {
    return supabase.from('group_user_mapping').insert({ group, user, role }).throwOnError();
  },

  async fetchGroup(groupId?: string): Promise<GroupWithMyRole | null> {
    if (!groupId) return null;

    const { data } = await supabase
      .from('event_groups_view')
      .select('*')
      .eq('id', groupId)
      .maybeSingle()
      .throwOnError();
    return data && ({ ...data, user_group_role: data.role } as GroupWithMyRole);
  },

  async fetchGroups(): Promise<GroupWithMyRole[]> {
    const response = await supabase.from('event_groups_view').select('*').throwOnError();
    return (response.data ?? []).map((row) => ({ ...row, user_group_role: row.role }) as GroupWithMyRole);
  },

  async fetchGroupUsers(groupId: string, role?: GroupRole): Promise<GroupUsers[]> {
    let query = fetchGroupUsers(groupId).throwOnError();
    if (role) query = query.eq('role', role);

    const result = await query;
    return result.data as unknown as GroupUsers[];
  },

  async fetchRequestedUsers(excludeUserId: string): Promise<GroupUserMapping[]> {
    const result = await supabase
      .from('group_user_mapping')
      .select('*')
      .eq('role', 'joinRequested')
      .neq('user', excludeUserId)
      .throwOnError();
    return result.data ?? [];
  },

  async addUsersToGroup(groupId: string, userIds: string[]) {
    const result = await supabase
      .from('group_user_mapping')
      .upsert(userIds.map((user) => ({ user, group: groupId, role: 'user' as GroupRole })))
      .select('*')
      .throwOnError();
    return result.data ?? [];
  },

  async declineJoinRequest(groupId: string, userId: string) {
    await supabase
      .from('group_user_mapping')
      .delete()
      .eq('group', groupId)
      .eq('user', userId)
      .eq('role', 'joinRequested')
      .throwOnError();
  },

  async removeUserFromGroup(groupId: string, userId: string) {
    const result = await supabase
      .schema('public')
      .from('group_user_mapping')
      .delete()
      .eq('group', groupId)
      .eq('user', userId)
      .throwOnError();
    return result.data;
  },

  async updateUserRole(groupId: string, userId: string, role: GroupRole) {
    const result = await supabase
      .schema('public')
      .from('group_user_mapping')
      .update({ role })
      .eq('group', groupId)
      .eq('user', userId)
      .throwOnError();
    return result.data;
  },

  async createGroupWithUser(group: Omit<Group, 'id'>, userId: string) {
    const result = await supabase
      .rpc('create_group_with_user', {
        group_access: group.access,
        group_color: group.color,
        group_description: group.description,
        group_name: group.name,
        parent: group.parent_group ?? undefined,
        role: 'admin',
        user_id: userId,
      })
      .throwOnError();
    return result.data!;
  },

  async updateGroup(groupId: string, update: TablesUpdate<'event_group'>) {
    const result = await supabase
      .schema('public')
      .from('event_group')
      .update({
        name: update.name,
        description: update.description,
        color: update.color,
        access: update.access,
        parent_group: update.parent_group,
      })
      .eq('id', groupId)
      .select('*')
      .single()
      .throwOnError();
    return result.data!;
  },
};
