import { queryClient } from '@/lib/queryClient';
import { NotificationsRepository } from '@/repository/NotificationsRepository';
import { Tables } from '@/types/helpers';
import { formatDateToDatabase } from '@/utils';
import { captureException } from '@sentry/react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Notification } from 'types/supabase';

export const notificationKeys = {
  all: ['notifications'] as const,
  unreadCount: () => [...notificationKeys.all, 'unread-count'] as const,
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

/** Number of unread notifications, for badges; cheaper than loading the list. */
export const useUnreadNotificationCount = (user: User | null) =>
  useQuery<number>({
    queryKey: notificationKeys.unreadCount(),
    enabled: !!user,
    queryFn: () => NotificationsRepository.fetchUnreadCount(user!.id),
  });

export const useDismissNotification = () =>
  useMutation({
    mutationFn: async ({ notficationId }: { notficationId: string }) => {
      return NotificationsRepository.dismissNotification(notficationId);
    },
    onMutate: async ({ notficationId }) => {
      await queryClient.cancelQueries({ queryKey: notificationKeys.all });
      const previousNotifications = queryClient.getQueryData<Notification[]>(notificationKeys.all);
      const previousCount = queryClient.getQueryData<number>(notificationKeys.unreadCount());
      const wasUnread = previousNotifications?.some((x) => x.id === notficationId && !x.dismissed_at);
      if (previousCount !== undefined && wasUnread) {
        queryClient.setQueryData(notificationKeys.unreadCount(), Math.max(0, previousCount - 1));
      }

      if (previousNotifications) {
        const newNotifications = previousNotifications.map((x) => {
          if (x.id === notficationId) {
            return {
              ...x,
              dismissed_at: formatDateToDatabase(new Date()),
            };
          }
          return x;
        });
        queryClient.setQueryData(notificationKeys.all, newNotifications);
      }

      return { previousNotifications, previousCount };
    },
    onError: (error, variables, context) => {
      captureException(error, {
        extra: {
          ...variables,
          ...error,
        },
        tags: { type: 'DismissNotification', scope: 'notifications' },
      });
      if (context?.previousNotifications) {
        queryClient.setQueryData(notificationKeys.all, context.previousNotifications);
      }
      if (context?.previousCount !== undefined) {
        queryClient.setQueryData(notificationKeys.unreadCount(), context.previousCount);
      }
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: notificationKeys.all });
    },
  });

export const useMarkAllNotificationsRead = (user: User) =>
  useMutation({
    mutationFn: () => NotificationsRepository.markAllNotificationsRead(user.id),
    onMutate: async () => {
      await queryClient.cancelQueries({ queryKey: notificationKeys.all });
      const previousNotifications = queryClient.getQueryData<Notification[]>(notificationKeys.all);
      const previousCount = queryClient.getQueryData<number>(notificationKeys.unreadCount());
      const now = formatDateToDatabase(new Date());
      queryClient.setQueryData<Notification[]>(notificationKeys.all, (old) =>
        old?.map((x) => (x.dismissed_at ? x : { ...x, dismissed_at: now }))
      );
      queryClient.setQueryData(notificationKeys.unreadCount(), 0);
      return { previousNotifications, previousCount };
    },
    onError: (error, _vars, context) => {
      captureException(error, { tags: { type: 'MarkAllNotificationsRead', scope: 'notifications' } });
      if (context?.previousNotifications) {
        queryClient.setQueryData(notificationKeys.all, context.previousNotifications);
      }
      if (context?.previousCount !== undefined) {
        queryClient.setQueryData(notificationKeys.unreadCount(), context.previousCount);
      }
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
      await queryClient.cancelQueries({ queryKey: notificationKeys.all });
      const previousNotifications = queryClient.getQueryData<Notification[]>(notificationKeys.all);

      const previousCount = queryClient.getQueryData<number>(notificationKeys.unreadCount());

      queryClient.setQueryData(notificationKeys.all, []);
      queryClient.setQueryData(notificationKeys.unreadCount(), 0);

      return { previousNotifications, previousCount };
    },
    onError: (error, _vars, context) => {
      captureException(error, {
        extra: {
          userName: user.name,
          userId: user.id,
          ...error,
        },
        tags: { type: 'MarkNotficiationsRead', scope: 'notifications' },
      });
      if (context?.previousNotifications) {
        queryClient.setQueryData(notificationKeys.all, context.previousNotifications);
      }
      if (context?.previousCount !== undefined) {
        queryClient.setQueryData(notificationKeys.unreadCount(), context.previousCount);
      }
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
    onError: (error, variables, context) => {
      captureException(error, {
        extra: {
          userName: user.name,
          userId: user.id,
          ...error,
          ...variables,
        },
        tags: { type: 'UpdateNotificationPerferences', scope: 'notifications' },
      });
      if (context?.previousNotificationTags) {
        queryClient.setQueryData(notificationKeys.preferences(user.id), context.previousNotificationTags);
      }
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: notificationKeys.preferences(user.id) });
    },
  });
