import { format } from 'date-fns';
import { type AppNotification, linkOf } from './NotificationRow';

/** One entry of the list: a single notification, or several about the same thing (newest first). */
export type NotificationGroup = AppNotification[];

/**
 * The list by day, and within a day one entry per topic and page, e.g. five new challenge entries become one.
 * Read and unread ones stay apart, so something already read never turns unread again when news arrives.
 */
export function groupNotifications(notifications: AppNotification[]): NotificationGroup[][] {
  const days = new Map<string, Map<string, NotificationGroup>>();
  for (const notification of notifications) {
    const day = format(new Date(notification.created_at), 'yyyy-MM-dd');
    const groups = days.get(day) ?? new Map<string, NotificationGroup>();
    const key = groupKey(notification);
    groups.set(key, [...(groups.get(key) ?? []), notification]);
    days.set(day, groups);
  }
  return [...days.values()].map((groups) => [...groups.values()]);
}

function groupKey(notification: AppNotification) {
  const { id, topic, title, dismissed_at } = notification;
  const link = linkOf(notification);
  // Without a page to open there is nothing that says two notifications belong together.
  if (link === undefined) return String(id);
  return JSON.stringify([topic, title, link, dismissed_at ? 'read' : 'unread']);
}
