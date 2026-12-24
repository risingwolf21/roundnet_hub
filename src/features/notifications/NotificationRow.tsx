import { sideBar } from '@/components/list/ListParts';
import { Item, ItemActions, ItemContent, ItemDescription, ItemMedia, ItemTitle } from '@/components/ui/item';
import { onEnterOrSpace } from '@/lib/onEnterOrSpace';
import { cn } from '@/lib/utils';
import type { useAllNotifications } from '@/tanstack/notifications';
import type { Json } from '@/types/supabase-generated.types';
import { ChevronRight } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { TopicIcon } from './TopicIcon';

export type AppNotification = NonNullable<ReturnType<typeof useAllNotifications>['data']>[number];

/** The page a notification leads to, if any. */
export function linkOf({ data }: AppNotification): string | undefined {
  const url = (data as { url?: Json } | null)?.url;
  return typeof url === 'string' ? url : undefined;
}

type Props = { notification: AppNotification; onOpen: () => void };

export const NotificationRow = ({ notification, onOpen }: Props) => {
  const { i18n } = useTranslation();
  const { title, body, created_at, dismissed_at } = notification;
  const isUnread = !dismissed_at;
  const time = new Intl.DateTimeFormat(i18n.resolvedLanguage, { timeStyle: 'short' }).format(new Date(created_at));

  return (
    <Item
      variant="outline"
      role="button"
      tabIndex={0}
      className={cn('cursor-pointer', sideBar(isUnread ? 'primary' : 'neutral'))}
      onClick={onOpen}
      onKeyDown={onEnterOrSpace(onOpen)}
    >
      <ItemMedia variant="icon">
        <TopicIcon topic={notification.topic} className={cn(!isUnread && 'text-muted-foreground')} />
      </ItemMedia>
      <ItemContent>
        <ItemTitle className={cn(!isUnread && 'font-normal text-muted-foreground')}>{title}</ItemTitle>
        {body && <ItemDescription className="line-clamp-3">{body}</ItemDescription>}
        <span className="text-xs text-muted-foreground">{time}</span>
      </ItemContent>
      {linkOf(notification) !== undefined && (
        <ItemActions>
          <ChevronRight className="size-5 text-muted-foreground" />
        </ItemActions>
      )}
    </Item>
  );
};
