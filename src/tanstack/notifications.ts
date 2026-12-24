import { queryClient } from '@/lib/queryClient';
import { NotificationsRepository } from '@/repository/NotificationsRepository';
import { Tables } from '@/types/helpers';
import { formatDateToDatabase } from '@/utils';
import { queryOptions, useMutation, useQuery } from '@tanstack/react-query';
import { Notification } from 'types/supabase';

export const notificationKeys = {
  all: ['notifications'] as const,
  unreadCount: () => [...notificationKeys.all, 'unread-count'] as const,
  expiredTrials: () => [...notificationKeys.all, 'expired-trials'] as const,
  byUser: (userId: string) => [...notificationKeys.all, 'byUser', userId] as const,
  topics: () => [...notificationKeys.all, 'topics'] as const,
  preferences: (userId: string) => [...notificationKeys.byUser(userId), 'preferences'] as const,
  tags: (userId: string) => [...notificationKeys.byUser(userId), 'tags'] as const,
};

export const useAllNotifications = (user: User | null) =>
  useQuery<Notification[]>({
    queryKey: notificationKeys.all,
    enabled: !!user,
    queryFn: () => NotificationsRepository.fetchNotifications(user!.id),
  });

/** Ids of the groups whose trial expired for the user. */
export const useExpiredTrialGroupIds = (user: User | null) =>
  useQuery<string[]>({
    queryKey: notificationKeys.expiredTrials(),
    enabled: !!user,
    queryFn: () => NotificationsRepository.fetchExpiredTrialGroupIds(user!.id),
  });

/** Number of unread notifications, for badges; cheaper than loading the list. */
export const unreadCountQueryOptions = (userId: string) =>
  queryOptions<number>({
    queryKey: notificationKeys.unreadCount(),
    queryFn: () => NotificationsRepository.fetchUnreadCount(userId),
  });

export const useUnreadNotificationCount = (user: User | null) =>
  useQuery({ ...unreadCountQueryOptions(user?.id ?? ''), enabled: !!user });

type Snapshot = { previousNotifications?: Notification[]; previousCount?: number };

/** Optimistic updates: stops running loads and remembers the list and the unread count to restore on error. */
const takeSnapshot = async (): Promise<Snapshot> => {
  await queryClient.cancelQueries({ queryKey: notificationKeys.all });
  return {
    previousNotifications: queryClient.getQueryData<Notification[]>(notificationKeys.all),
    previousCount: queryClient.getQueryData<number>(notificationKeys.unreadCount()),
  };
};

const restoreSnapshot = (snapshot?: Snapshot) => {
  if (snapshot?.previousNotifications) {
    queryClient.setQueryData(notificationKeys.all, snapshot.previousNotifications);
  }
  if (snapshot?.previousCount !== undefined) {
    queryClient.setQueryData(notificationKeys.unreadCount(), snapshot.previousCount);
  }
};

/** Marks the given notifications as read. */
export const useDismissNotifications = () =>
  useMutation({
    mutationFn: async ({ notificationIds }: { notificationIds: string[] }) => {
      return NotificationsRepository.dismissNotifications(notificationIds);
    },
    onMutate: async ({ notificationIds }) => {
      const snapshot = await takeSnapshot();
      const { previousNotifications, previousCount } = snapshot;
      const newlyRead = (previousNotifications ?? []).filter(
        (notification) => notificationIds.includes(notification.id) && !notification.dismissed_at
      ).length;
      if (previousCount !== undefined && newlyRead > 0) {
        queryClient.setQueryData(notificationKeys.unreadCount(), Math.max(0, previousCount - newlyRead));
      }

      if (previousNotifications) {
        const newNotifications = previousNotifications.map((notification) => {
          if (notificationIds.includes(notification.id)) {
            return {
              ...notification,
              dismissed_at: formatDateToDatabase(new Date()),
            };
          }
          return notification;
        });
        queryClient.setQueryData(notificationKeys.all, newNotifications);
      }

      return snapshot;
    },
    onError: (_error, _variables, context) => {
      restoreSnapshot(context);
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: notificationKeys.all });
    },
  });

export const useMarkAllNotificationsRead = (user: User) =>
  useMutation({
    mutationFn: () => NotificationsRepository.markAllNotificationsRead(user.id),
    onMutate: async () => {
      const snapshot = await takeSnapshot();
      const now = formatDateToDatabase(new Date());
      queryClient.setQueryData<Notification[]>(notificationKeys.all, (old) =>
        old?.map((notification) => (notification.dismissed_at ? notification : { ...notification, dismissed_at: now }))
      );
      queryClient.setQueryData(notificationKeys.unreadCount(), 0);
      return snapshot;
    },
    onError: (_error, _vars, context) => {
      restoreSnapshot(context);
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: notificationKeys.all });
    },
  });

export const useMarkNotificationsAsRead = (user: User) =>
  useMutation({
    mutationFn: async () => {
      return NotificationsRepository.clearAllNotifications(user.id);
    },
    onMutate: async () => {
      const snapshot = await takeSnapshot();
      queryClient.setQueryData(notificationKeys.all, []);
      queryClient.setQueryData(notificationKeys.unreadCount(), 0);

      return snapshot;
    },
    onError: (_error, _vars, context) => {
      restoreSnapshot(context);
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: notificationKeys.all });
    },
  });

export const useNotificationTags = (user: User) =>
  useQuery<Tables<'notifications', 'user_notification_preferences'>[]>({
    queryKey: notificationKeys.preferences(user.id),
    queryFn: () => NotificationsRepository.fetchNotificationPreferences(user.id),
  });

export const useNotificationTopics = () =>
  useQuery<Tables<'notifications', 'notification_topics'>[]>({
    queryKey: notificationKeys.topics(),
    queryFn: () => NotificationsRepository.fetchNotificationTopics(),
  });

export const useUpdateNotificationPreferences = (user: User) =>
  useMutation({
    mutationFn: async ({
      topic,
      enabled,
      channel = 'webpush',
      scopeType,
      scopeId,
    }: {
      topic: string;
      enabled: boolean;
      channel?: string;
      scopeType: string;
      scopeId?: string;
    }) => {
      return NotificationsRepository.setNotificationPreference({ topic, enabled, channel, scopeType, scopeId });
    },
    onMutate: async ({ topic, enabled, channel, scopeType, scopeId }) => {
      await queryClient.cancelQueries({ queryKey: notificationKeys.tags(user.id) });
      const previousNotificationTags = queryClient.getQueryData<Tables<'user_notification_preferences'>[]>([
        'notifications',
        user.id,
        'preferences',
      ]);

      if (previousNotificationTags) {
        const newNotificationTags = [
          ...previousNotificationTags,
          {
            topic,
            enabled,
            channel,
            scope_id: scopeId,
            scope_type: scopeType,
          },
        ] as Tables<'user_notification_preferences'>[];
        queryClient.setQueriesData({ queryKey: notificationKeys.preferences(user.id) }, newNotificationTags);
      }

      return { previousNotificationTags };
    },
    onError: (_error, _variables, context) => {
      if (context?.previousNotificationTags) {
        queryClient.setQueryData(notificationKeys.preferences(user.id), context.previousNotificationTags);
      }
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: notificationKeys.preferences(user.id) });
    },
  });
