import { supabase } from '@/lib/supabase';
import { Database, Tables } from '@/types/supabase-generated.types';
import { FullPayment, UserWithGroups } from '@/types/supabaseTypes';
import { FunctionsHttpError, PostgrestSingleResponse } from '@supabase/supabase-js';

/** The admin analytics reports (see AdminAnalytics.tsx). */
export type RpcName =
  | 'admin_analytics_attendance_ranking'
  | 'admin_analytics_drinks_ranking'
  | 'admin_analytics_trainer_ranking'
  | 'admin_analytics_trainings_without_trainer'
  | 'admin_challenge_zero_points_candidates';
export type PushDevice = Database['public']['Functions']['admin_user_push_devices']['Returns'][number];
export type AuditEntry = Database['public']['Functions']['admin_audit_log']['Returns'][number];
export type AuditFilter = { importantOnly: boolean; person?: string; personRole: 'subject' | 'actor' };

export type UserEdited = { userId: string; displayName: string };

const AUDIT_PAGE_SIZE = 50;

export const fetchGroupWithUsers = () =>
  supabase.from('event_group').select('*, mapping: group_user_mapping ( user: user(*), group, role, trial_started_at, trial_event_limit )');

export const AdminUsersRepository = {
  async removeUsersFromGroup(group: Group, users: User[]): Promise<PostgrestSingleResponse<null>> {
    return supabase
      .from('group_user_mapping')
      .delete()
      .eq('group', group.id)
      .in(
        'user',
        users.map((x) => x.id)
      )
      .throwOnError();
  },

  async fetchSingleGroupWithUsers(groupId: string): Promise<PostgrestSingleResponse<GroupWithUsers>> {
    return fetchGroupWithUsers().eq('id', groupId).single().throwOnError();
  },

  async deactivateUser(user: User): Promise<void> {
    await supabase.from('payments').update({ paymentState: 'Fulfilled' }).eq('user', user.id);
    await supabase.from('user').update({ verified: false }).eq('id', user.id);
  },

  async updateUser(user: UserEdited): Promise<User | null> {
    const result = await supabase
      .from('user')
      .update({ displayName: user.displayName })
      .eq('id', user.userId)
      .select('*')
      .single()
      .throwOnError();
    return result.data;
  },

  /** Sets another user's password (reset-user-password edge function); errors come back in `language`. */
  async resetUserPassword(userId: string, newPassword: string, language: string) {
    const { error } = await supabase.functions.invoke('reset-user-password', {
      body: { userId, newPassword },
      headers: { 'Accept-Language': language },
    });
    if (error instanceof FunctionsHttpError) throw new Error(await error.context.text());
    if (error) throw error;
  },

  async fetchNotVerifiedUsers(): Promise<PostgrestSingleResponse<User[]>> {
    return supabase.from('user').select('*').eq('verified', false).returns<User[]>().throwOnError();
  },

  async fetchAllUsersWithGroups(): Promise<UserWithGroups[]> {
    const result = await supabase
      .from('user')
      .select('*, groups: group_user_mapping ( group: event_group ( * ))')
      .order('displayName', { ascending: true })
      .throwOnError();

    return (
      result.data?.map((x) => ({
        ...x,
        groups: x.groups.map((x: any) => x.group) ?? [],
      })) ?? []
    );
  },

  async fetchAuditLog(filter: AuditFilter, beforeId?: number) {
    const { data } = await supabase
      .rpc('admin_audit_log', {
        p_before_id: beforeId,
        p_important_only: filter.importantOnly,
        p_person: filter.person,
        p_person_role: filter.personRole,
        p_limit: AUDIT_PAGE_SIZE,
      })
      .throwOnError();
    const rows = data ?? [];
    return { data: rows, nextBefore: rows.length === AUDIT_PAGE_SIZE ? rows[rows.length - 1].id : undefined };
  },

  async fetchPushDevices(): Promise<PushDevice[]> {
    const result = await supabase.rpc('admin_user_push_devices').throwOnError();
    return result.data ?? [];
  },

  async addUsersToGroup(group: Group, users: User[]): Promise<Tables<'group_user_mapping'>[]> {
    const result = await supabase
      .from('group_user_mapping')
      .upsert(
        users.map((x) => {
          return {
            user: x.id,
            group: group.id,
          };
        })
      )
      .select('*')
      .throwOnError();
    return result.data ?? [];
  },

  async fetchUnlinkedPlayers() {
    const result = await supabase.schema('games').from('players').select('*').is('linked_user_id', null);
    if (result.error) throw result.error;
    return result.data ?? [];
  },

  async fetchOpenPayments(): Promise<FullPayment[]> {
    const response = await supabase
      .from('payments')
      .select('id, created_at, paymentState, amountToPay, userId: user, user (id, displayName, name, email), history (*)')
      .eq('paymentState', 'Open' as PaymentState)
      .order('displayName', { referencedTable: 'user', ascending: true })
      .returns<FullPayment[]>();
    if (response.error) throw response.error;
    return response.data ?? [];
  },

  async confirmPayment(userId: string) {
    const result = await supabase
      .from('payments')
      .update({ paymentState: 'Fulfilled' as PaymentState })
      .eq('user', userId)
      .eq('paymentState', 'Open' as PaymentState)
      .select('*')
      .single();
    return result.data;
  },

  async runAnalytics(rpc: RpcName, params: Record<string, any>) {
    const cleanParams = Object.fromEntries(
      Object.entries(params).filter(([_, v]) => v !== null && v !== undefined && v !== '')
    );
    const { data, error } = await supabase.rpc(rpc, cleanParams as Database['public']['Functions'][RpcName]['Args']);
    if (error) throw error;
    return data as any[];
  },

  async fetchTableOptions(table: keyof Database['public']['Tables'], labelField: string = 'name') {
    const { data, error } = await supabase.from(table).select(`id, ${labelField}`).limit(100);
    if (error) throw error;
    return (data as any) || [];
  },
};
