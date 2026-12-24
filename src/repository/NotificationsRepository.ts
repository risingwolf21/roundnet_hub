import { supabase } from '@/lib/supabase';
import { Tables } from '@/types/helpers';
import { Database } from '@/types/supabase-generated.types';
import { formatDateToDatabase } from '@/utils';
import { Notification } from 'types/supabase';

export const NOTIFICATIONS_LIMIT = 100;

export const NotificationsRepository = {
  /** Saves this browser's push subscription (or revives a revoked one). Returns the query, so callers decide on errors. */
  upsertWebPushSubscription(args: Database['notifications']['Functions']['upsert_webpush_subscription']['Args']) {
    return supabase.schema('notifications').rpc('upsert_webpush_subscription', args);
  },

  async revokeWebPushSubscription(endpoint: string) {
    await supabase
      .schema('notifications')
      .from('web_push_subscriptions')
      .update({ revoked_at: new Date().toISOString() })
      .eq('endpoint', endpoint);
  },

  /** The browser can still hold a subscription the server has revoked; only an active server row receives pushes. */
  async isWebPushSubscriptionActive(endpoint: string) {
    const { data } = await supabase
      .schema('notifications')
      .from('web_push_subscriptions')
      .select('id')
      .eq('endpoint', endpoint)
      .is('revoked_at', null)
      .maybeSingle();
    return !!data;
  },

  /** The newest notifications of the user (all of them could be several hundred KB). */
  async fetchNotifications(userId: string): Promise<Notification[]> {
    const result = await supabase
      .schema('notifications')
      .from('notifications')
      .select('*')
      .eq('user', userId)
      .order('created_at', { ascending: false })
      .limit(NOTIFICATIONS_LIMIT)
      .throwOnError();
    return result.data ?? [];
  },

  /** Groups whose trial expired for the user (looked up on their own, as the list holds only the newest ones). */
  async fetchExpiredTrialGroupIds(userId: string): Promise<string[]> {
    const result = await supabase
      .schema('notifications')
      .from('notifications')
      .select('data')
      .eq('user', userId)
      .eq('topic', 'group.trial.expired')
      .throwOnError();
    return (result.data ?? [])
      .map((notification) => (notification.data as { group?: string } | null)?.group)
      .filter((group): group is string => !!group);
  },

  /** Counts the unread notifications without loading them. */
  async fetchUnreadCount(userId: string): Promise<number> {
    const result = await supabase
      .schema('notifications')
      .from('notifications')
      .select('id', { count: 'exact', head: true })
      .eq('user', userId)
      .is('dismissed_at', null)
      .throwOnError();
    return result.count ?? 0;
  },

  async dismissNotifications(notificationIds: string[]) {
    const result = await supabase
      .schema('notifications')
      .from('notifications')
      .update({ dismissed_at: formatDateToDatabase(new Date()) })
      .in('id', notificationIds)
      .throwOnError();
    return result;
  },

  /** Marks every unread notification of the user as read. */
  async markAllNotificationsRead(userId: string) {
    const result = await supabase
      .schema('notifications')
      .from('notifications')
      .update({ dismissed_at: formatDateToDatabase(new Date()) })
      .eq('user', userId)
      .is('dismissed_at', null)
      .throwOnError();
    return result;
  },

  async clearAllNotifications(userId: string) {
    const result = await supabase
      .schema('notifications')
      .from('notifications')
      .delete()
      .eq('user', userId)
      .throwOnError();
    return result;
  },

  async fetchNotificationPreferences(
    userId: string
  ): Promise<Tables<'notifications', 'user_notification_preferences'>[]> {
    const result = await supabase
      .schema('notifications')
      .from('user_notification_preferences')
      .select('*')
      .eq('user', userId)
      .throwOnError();
    return result.data ?? [];
  },

  async fetchNotificationTopics(): Promise<Tables<'notifications', 'notification_topics'>[]> {
    const result = await supabase.schema('notifications').from('notification_topics').select('*').throwOnError();
    return result.data ?? [];
  },

  async setNotificationPreference(params: {
    topic: string;
    enabled: boolean;
    channel?: string;
    scopeType: string;
    scopeId?: string;
  }) {
    const result = await supabase
      .schema('notifications')
      .rpc('set_notification_pref', {
        p_topic: params.topic,
        p_enabled: params.enabled,
        p_channel: params.channel ?? 'webpush',
        p_scope_type: params.scopeType,
        p_scope_id: params.scopeId,
      })
      .throwOnError();
    return result.data;
  },
};
