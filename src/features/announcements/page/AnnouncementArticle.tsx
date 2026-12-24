import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import type { useAnnouncement } from '@/tanstack/announcements';
import { getInitials } from '@/utils';
import { format } from 'date-fns';
import { Pin } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { AnnouncementImageGrid } from '../AnnouncementImageGrid';
import { GroupTags } from '../AnnouncementParts';
import { AnnouncementReactions } from '../AnnouncementReactions';
import { Linkified } from '../linkify';

type Announcement = NonNullable<ReturnType<typeof useAnnouncement>['data']>;

/** The announcement itself: groups, title, author, text, images and reactions. */
export const AnnouncementArticle = ({ announcement }: { announcement: Announcement }) => {
  const { t } = useTranslation();
  const { id, title, body, groups, is_pinned, pinned_until } = announcement;
  return (
    <article className="flex flex-col gap-3 rounded-xl border bg-card p-4">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        {is_pinned && pinned_until && (
          <Badge variant="secondary">
            <Pin />
            {t('announcements.detail.pinnedUntil', { date: format(new Date(pinned_until), 'dd.MM.') })}
          </Badge>
        )}
        <GroupTags groupIds={groups} />
      </div>
      <h1 className="text-xl leading-tight font-semibold break-words">{title}</h1>
      <Author announcement={announcement} />
      {body && (
        <p className="text-sm leading-relaxed break-words whitespace-pre-wrap">
          <Linkified text={body} />
        </p>
      )}
      <AnnouncementImageGrid id={id} />
      <AnnouncementReactions id={id} />
    </article>
  );
};

const Author = ({
  announcement: { author_avatar, author_name, created_at, edited_at },
}: {
  announcement: Announcement;
}) => {
  const { t } = useTranslation();
  return (
    <div className="flex items-center gap-2.5">
      <Avatar size="sm">
        <AvatarImage src={author_avatar ?? undefined} alt={author_name ?? ''} />
        <AvatarFallback>{getInitials(author_name ?? '?')}</AvatarFallback>
      </Avatar>
      <div className="min-w-0 text-sm leading-tight">
        <div className="truncate font-medium">{author_name ?? t('announcements.unknownAuthor')}</div>
        <div className="text-xs text-muted-foreground">
          {format(new Date(created_at), 'dd.MM.yyyy, HH:mm')}
          {edited_at && ` · ${t('announcements.detail.edited')}`}
        </div>
      </div>
    </div>
  );
};
