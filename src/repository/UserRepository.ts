import { supabase } from '@/lib/supabase';
import { TablesUpdate } from '@/types/supabase-generated.types';
import { GroupWithUserRole } from '@/types/supabaseTypes';
import { PostgrestSingleResponse } from '@supabase/supabase-js';

export const fetchGroups = () => supabase.schema('public').from('group_user_mapping').select('*, event_group(*)');
export const fetchSimpleUser = () => supabase.from('user').select('id, name, avatarUrl');

export const UserRepository = {
  /** Users for a picker: only `onlyUsers` when given, never the `excluded` ones. */
  async fetchUsers(onlyUsers: string[] | undefined, excluded: string[]): Promise<User[]> {
    if (onlyUsers?.length === 0) return [];
    let query = supabase.schema('public').from('user').select('*');
    if (onlyUsers) query = query.in('id', onlyUsers);
    if (excluded.length > 0) query = query.not('id', 'in', `(${excluded.join(',')})`);
    const result = await query.throwOnError();
    return result.data ?? [];
  },

  async fetchUser(userId: string): Promise<PostgrestSingleResponse<User>> {
    return supabase.from('user').select('*').eq('id', userId).single().throwOnError();
  },

  async fetchGroupsForUser(userId: string): Promise<GroupWithUserRole[]> {
    const { data } = await fetchGroups().eq('user', userId).throwOnError();
    if (!data) return [];
    return data.map(
      (row) =>
        ({
          ...row.event_group,
          user_role: row.role,
        }) as GroupWithUserRole
    );
  },

  async fetchProfile(userId: string) {
    const result = await supabase
      .schema('public')
      .from('user')
      .select('*')
      .eq('id', userId)
      .maybeSingle()
      .throwOnError();
    return result?.data ?? null;
  },

  /** The caller's secret calendar feed token; reset replaces it so old subscriptions stop working. */
  async fetchCalendarFeedToken(reset = false) {
    const result = await supabase.rpc('calendar_feed_token', { p_reset: reset }).throwOnError();
    return result.data;
  },

  async fetchLinkedPlayer(userId: string) {
    const result = await supabase
      .schema('games')
      .from('players')
      .select('*')
      .eq('linked_user_id', userId)
      .maybeSingle()
      .throwOnError();
    return result?.data ?? null;
  },

  async listAvatarFiles(userId: string) {
    return supabase.storage.from('user').list(`${userId}`);
  },

  async removeAvatarFiles(paths: string[]) {
    return supabase.storage.from('user').remove(paths);
  },

  async uploadAvatar(path: string, file: File | Blob, options?: { upsert?: boolean }) {
    return supabase.storage.from('user').upload(path, file, options);
  },

  getAvatarUrl(path: string): string | null {
    const { data } = supabase.storage.from('user').getPublicUrl(path);
    return data?.publicUrl ?? null;
  },

  async updateProfile(userId: string, update: TablesUpdate<'user'>) {
    const { data } = await supabase
      .from('user')
      .update(update)
      .eq('id', userId)
      .select('*')
      .maybeSingle()
      .throwOnError();
    return data;
  },
};
