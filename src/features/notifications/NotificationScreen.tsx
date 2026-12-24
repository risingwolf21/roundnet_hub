import { ListError, ListSectionHeader, ListSkeleton } from '@/components/list/ListParts';
import { PullToRefresh } from '@/components/PullToRefresh';
import {
  useAllNotifications,
  useDismissNotifications,
  useMarkAllNotificationsRead,
  useMarkNotificationsAsRead,
} from '@/tanstack/notifications';
import { useGrants } from '../auth/GrantsContext';

import { AppBar } from '@/components/ui/appbar';
import { Button } from '@/components/ui/button';
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty';
import { useDialogs } from '@/contexts/DialogsProvider';
import { isSameDay, subDays } from 'date-fns';
import { BellOff, CheckCheck, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { groupNotifications, type NotificationGroup } from './groupNotifications';
import { NotificationGroupRow } from './NotificationGroupRow';
import { linkOf, NotificationRow } from './NotificationRow';

const NotificationScreen = () => {
  const { t } = useTranslation();
  const { user } = useGrants();
  const navigate = useNavigate();
  const { data: notifications = [], isLoading, isError, refetch } = useAllNotifications(user);
  const dismissNotifications = useDismissNotifications();
  const dayTitle = useDayTitle();

  const days = useMemo(() => groupNotifications(notifications), [notifications]);
  const unreadCount = notifications.filter((notification) => !notification.dismissed_at).length;

  /** Marks everything in the group as read and goes to its page. */
  const open = (group: NotificationGroup) =>
    dismissNotifications.mutate(
      { notificationIds: group.map((notification) => notification.id) },
      {
        onSettled: () => {
          const link = linkOf(group[0]);
          if (link !== undefined) navigate(link);
        },
      }
    );

  const list = () => {
    if (isLoading) return <ListSkeleton rows={6} />;
    if (isError) {
      return (
        <ListError
          title={t('notifications.screen.loadError')}
          retryLabel={t('challenge.list.retry')}
          onRetry={() => refetch()}
        />
      );
    }
    if (notifications.length === 0) return <NoNotifications />;
    return days.map((groupsOfDay, index) => {
      const day = new Date(groupsOfDay[0][0].created_at);
      const isFirst = index === 0;
      return (
        <section key={day.toDateString()} className="flex flex-col gap-2">
          <ListSectionHeader
            title={dayTitle(day)}
            count={isFirst && unreadCount > 0 ? unreadCount : undefined}
            className={isFirst ? undefined : 'pt-4'}
          />
          {groupsOfDay.map((group) => {
            // The oldest one stays the same when news arrives, so an unfolded group stays unfolded.
            const key = group[group.length - 1].id;
            if (group.length === 1) {
              return <NotificationRow key={key} notification={group[0]} onOpen={() => open(group)} />;
            }
            return <NotificationGroupRow key={key} group={group} onOpen={() => open(group)} />;
          })}
        </section>
      );
    });
  };

  return (
    <div>
      <AppBar className="!border-b !shadow-sm" title={t('notifications.screen.title')} user={user} />
      {notifications.length > 0 && <Toolbar unreadCount={unreadCount} />}
      <main className="flex-1 size-full pb-safe-bottom">
        <PullToRefresh onRefresh={() => refetch()}>
          <div className="mx-auto flex w-full max-w-5xl flex-col gap-2 p-4">{list()}</div>
        </PullToRefresh>
      </main>
    </div>
  );
};

export default NotificationScreen;

/** "Today", "yesterday", or the date of the day. */
const useDayTitle = () => {
  const { i18n } = useTranslation();
  const language = i18n.resolvedLanguage;
  // eslint-disable-next-line @eslint-react/naming-convention/use-state
  const [now] = useState(() => new Date());
  const relative = new Intl.RelativeTimeFormat(language, { numeric: 'auto' });
  const absolute = new Intl.DateTimeFormat(language, { weekday: 'long', day: 'numeric', month: 'long' });
  return (day: Date) => {
    if (isSameDay(day, now)) return relative.format(0, 'day');
    if (isSameDay(day, subDays(now, 1))) return relative.format(-1, 'day');
    return absolute.format(day);
  };
};

/** How many are unread, and buttons to mark all as read or to delete all. */
const Toolbar = ({ unreadCount }: { unreadCount: number }) => {
  const { t } = useTranslation();
  const { user } = useGrants();
  const dialogs = useDialogs();
  const clearAll = useMarkNotificationsAsRead(user);
  const readAll = useMarkAllNotificationsRead(user);

  const confirmClearAll = async () => {
    const confirmed = await dialogs.confirm(t('notifications.screen.clearTitle'), {
      message: t('notifications.screen.clearDescription'),
      okText: t('notifications.screen.clearConfirm'),
    });
    if (confirmed) clearAll.mutate();
  };

  return (
    <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-2 border-b px-4 py-2">
      <span className="text-muted-foreground flex-1 text-sm">
        {t('notifications.screen.unreadCount', { count: unreadCount })}
      </span>
      <Button
        variant="outline"
        size="lg"
        disabled={unreadCount === 0 || readAll.isPending}
        onClick={() => readAll.mutate()}
      >
        <CheckCheck />
        {t('notifications.screen.readAll')}
      </Button>
      <Button
        variant="ghost"
        size="lg"
        className="text-destructive hover:text-destructive"
        disabled={clearAll.isPending}
        onClick={confirmClearAll}
      >
        <Trash2 />
        {t('notifications.screen.clearShort')}
      </Button>
    </div>
  );
};

const NoNotifications = () => {
  const { t } = useTranslation();
  return (
    <Empty className="mt-12">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <BellOff />
        </EmptyMedia>
        <EmptyTitle>{t('notifications.screen.empty')}</EmptyTitle>
        <EmptyDescription>{t('notifications.screen.emptyDescription')}</EmptyDescription>
      </EmptyHeader>
    </Empty>
  );
};
