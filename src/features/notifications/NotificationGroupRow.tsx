import { sideBar } from '@/components/list/ListParts';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Item, ItemActions, ItemContent, ItemDescription, ItemMedia, ItemTitle } from '@/components/ui/item';
import { onEnterOrSpace } from '@/lib/onEnterOrSpace';
import { cn } from '@/lib/utils';
import { ChevronDown } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { NotificationGroup } from './groupNotifications';
import { TopicIcon } from './TopicIcon';

type Props = { group: NotificationGroup; onOpen: () => void };

/** Several notifications about the same thing. A tap unfolds them, the button below opens their page. */
export const NotificationGroupRow = ({ group, onOpen }: Props) => {
  const { t, i18n } = useTranslation();
  const [isExpanded, setIsExpanded] = useState(false);
  const newest = group[0];
  const isUnread = !newest.dismissed_at;
  const timeFormat = new Intl.DateTimeFormat(i18n.resolvedLanguage, { timeStyle: 'short' });
  const time = (createdAt: string) => timeFormat.format(new Date(createdAt));
  const toggle = () => setIsExpanded(!isExpanded);

  return (
    <div className="flex flex-col">
      <Item
        variant="outline"
        role="button"
        tabIndex={0}
        aria-expanded={isExpanded}
        className={cn('cursor-pointer', sideBar(isUnread ? 'primary' : 'neutral'), isExpanded && 'rounded-b-none')}
        onClick={toggle}
        onKeyDown={onEnterOrSpace(toggle)}
      >
        <ItemMedia variant="icon">
          <TopicIcon topic={newest.topic} className={cn(!isUnread && 'text-muted-foreground')} />
        </ItemMedia>
        <ItemContent>
          <ItemTitle className={cn(!isUnread && 'font-normal text-muted-foreground')}>{newest.title}</ItemTitle>
          {!isExpanded && newest.body && (
            <ItemDescription className="line-clamp-3">
              {t('notifications.screen.latest', { text: newest.body })}
            </ItemDescription>
          )}
          <span className="text-xs text-muted-foreground">{time(newest.created_at)}</span>
        </ItemContent>
        <ItemActions>
          <Badge
            variant={isUnread ? 'default' : 'secondary'}
            aria-label={t('notifications.screen.groupCount', { count: group.length })}
          >
            {group.length}
          </Badge>
          <ChevronDown
            className={cn('size-5 text-muted-foreground transition-transform', isExpanded && 'rotate-180')}
          />
        </ItemActions>
      </Item>
      {isExpanded && (
        <div className="flex flex-col gap-3 rounded-b-lg border border-t-0 p-3">
          <ul className="flex flex-col divide-y text-sm">
            {group.map((notification) => (
              <li key={notification.id} className="flex items-baseline gap-3 py-2 first:pt-0">
                <span className="min-w-0 flex-1 break-words">{notification.body ?? notification.title}</span>
                <span className="shrink-0 text-xs text-muted-foreground">{time(notification.created_at)}</span>
              </li>
            ))}
          </ul>
          <Button variant="outline" size="lg" onClick={onOpen}>
            {t('notifications.screen.open')}
          </Button>
        </div>
      )}
    </div>
  );
};
