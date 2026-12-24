import { supabase } from '@/lib/supabase';

export const GrantsRepository = {
  async fetchAdminGroups() {
    const result = await supabase.from('event_groups_view').select('*').eq('role', 'admin').throwOnError();
    return result.data ?? [];
  },

  async fetchPermissions(): Promise<string[]> {
    const { data } = await supabase.from('permissions').select('name').order('name').throwOnError();
    return data?.map((row) => row.name) ?? [];
  },

  async fetchFeatures(): Promise<string[]> {
    const { data } = await supabase.from('features').select('name').order('name').throwOnError();
    return data?.map((row) => row.name) ?? [];
  },

  async fetchPermissionCatalog() {
    const result = await supabase.from('permissions').select('name, description').order('name').throwOnError();
    return result.data ?? [];
  },

  async fetchFeatureCatalog() {
    const result = await supabase.from('features').select('name, description').order('name').throwOnError();
    return result.data ?? [];
  },

  /** Number of permissions and features every group holds, in a single round trip. A plain object, not a Map:
   * the query cache is persisted as JSON, and a restored Map comes back as `{}` without `.get`. */
  async fetchGroupGrantCounts() {
    const [perms, feats] = await Promise.all([
      supabase.from('group_permissions').select('group').throwOnError(),
      supabase.from('group_features').select('group').throwOnError(),
    ]);
    const counts: Record<string, { perms: number; feats: number }> = {};
    const entry = (id: string) => (counts[id] ??= { perms: 0, feats: 0 });
    perms.data?.forEach((row) => entry(row.group).perms++);
    feats.data?.forEach((row) => entry(row.group).feats++);
    return counts;
  },

  async fetchDirectGrantSummary() {
    const result = await supabase.from('user_direct_grants').select('kind, user:user(*)').throwOnError();
    const users = new Map<string, { user: User; perms: number; feats: number }>();
    result.data?.forEach((row) => {
      const entry = users.get(row.user.id) ?? { user: row.user as User, perms: 0, feats: 0 };
      if (row.kind === 'perm') entry.perms++;
      else entry.feats++;
      users.set(row.user.id, entry);
    });
    return [...users.values()];
  },

  async fetchUserEffectiveGrants(userId: string) {
    const result = await supabase.rpc('admin_user_effective_grants', { p_user: userId }).throwOnError();
    return result.data ?? [];
  },

  async fetchUserPermissionGrants(userId: string): Promise<string[]> {
    const { data } = await supabase
      .from('user_direct_grants')
      .select('*')
      .eq('kind', 'perm')
      .eq('user', userId)
      .throwOnError();
    return data?.map((row) => row.key) ?? [];
  },

  async fetchUserFeatureGrants(userId: string): Promise<string[]> {
    const { data } = await supabase
      .from('user_direct_grants')
      .select('*')
      .eq('kind', 'feat')
      .eq('user', userId)
      .throwOnError();
    return data?.map((row) => row.key) ?? [];
  },

  async fetchGroupPermissions(groupId: string): Promise<string[]> {
    const { data } = await supabase
      .from('group_permissions')
      .select('group, permission')
      .eq('group', groupId)
      .throwOnError();
    return data?.map((row) => row.permission) ?? [];
  },

  async fetchGroupFeatures(groupId: string): Promise<string[]> {
    const { data, error } = await supabase.from('group_features').select('group, feature').eq('group', groupId);
    if (error && error.code === '42P01') return [];
    if (error) throw error;
    return data?.map((row) => row.feature) ?? [];
  },

  async grantUserGrants(user: string, perms: string[], feats: string[]) {
    const result = await supabase
      .rpc('grant_user_grants', { p_user: user, p_perms: perms, p_feats: feats })
      .throwOnError();
    return result.data;
  },

  async revokeUserGrants(user: string, perms: string[], feats: string[]) {
    const result = await supabase
      .rpc('revoke_user_grants', { p_user: user, p_perms: perms, p_feats: feats })
      .throwOnError();
    return result.data;
  },

  async grantGroupGrants(group: string, perms: string[], feats: string[]) {
    const result = await supabase
      .rpc('grant_group_grants', { p_group: group, p_perms: perms, p_feats: feats })
      .throwOnError();
    return result.data;
  },

  async revokeGroupGrants(group: string, perms: string[], feats: string[]) {
    const result = await supabase
      .rpc('revoke_group_grants', { p_group: group, p_perms: perms, p_feats: feats })
      .throwOnError();
    return result.data;
  },

  async fetchUserGrants(userId: string) {
    const { data } = await supabase.from('user_grants_view').select('kind,key').eq('user', userId).throwOnError();
    return data;
  },
};
