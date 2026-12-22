import { DangerZone } from '@/components/DangerZone';
import { ListError } from '@/components/list/ListParts';
import { PullToRefresh } from '@/components/PullToRefresh';
import { AppBar } from '@/components/ui/appbar';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty';
import { Skeleton } from '@/components/ui/skeleton';
import { useDialogs } from '@/contexts/DialogsProvider';
import { queryClient } from '@/lib/queryClient';
import {
  announcementKeys,
  useAnnouncement,
  useAnnouncementReadStatus,
  useDeleteAnnouncement,
  useMarkAnnouncementRead,
} from '@/tanstack/announcements';
import { useEvent } from '@/tanstack/events';
import { getInitials } from '@/utils';
import { withProfiler } from '@sentry/react';
import { format } from 'date-fns';
import { ChevronRight, Eye, Megaphone, Pencil, Pin, Trash2 } from 'lucide-react';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Navigate, useNavigate, useParams } from 'react-router';
import { useGrants } from '../auth/GrantsContext';
import { AnnouncementImageGrid } from './AnnouncementImageGrid';
import { AnnouncementComments } from './AnnouncementComments';
import { GroupTags } from './AnnouncementParts';
import { AnnouncementReactions } from './AnnouncementReactions';
import { CreateOrUpdateAnnouncementDialog } from './dialogs/CreateOrUpdateAnnouncementDialog';
import { ReadStatusDialog } from './dialogs/ReadStatusDialog';
import { Linkified } from './linkify';

const LinkedEvent = ({ eventId }: { eventId: string }) => {
  const navigate = useNavigate();
  const { data: event } = useEvent(eventId);
  // Hidden when the reader can't see the event (not in its group) or it was deleted.
  if (!event) return null;
  const start = new Date(event.startingDateTime);
  return (
    <button
      type="button"
      onClick={() => navigate(`/training/event/${event.id}`)}
      className="flex w-full items-center gap-3 rounded-xl border border-l-4 border-l-info bg-card p-2.5 text-left"
    >
      <span className="flex w-11 shrink-0 flex-col items-center rounded-lg bg-info/15 py-1 leading-tight text-info-foreground">
        <span className="text-[10px] font-semibold uppercase">{format(start, 'EEE')}</span>
        <span className="text-lg font-bold">{format(start, 'd')}</span>
        <span className="text-[10px] font-semibold uppercase">{format(start, 'MMM')}</span>
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-semibold">{event.title}</span>
        <span className="block truncate text-xs text-muted-foreground">{format(start, 'HH:mm')}</span>
      </span>
      <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
    </button>
  );
};

const AnnouncementDetail = ({ id }: { id: string }) => {
  const { t } = useTranslation();
  const { user } = useGrants();
  const dialogs = useDialogs();
  const navigate = useNavigate();
  const { data: announcement, isLoading, error, refetch } = useAnnouncement(id);
  const { data: readers } = useAnnouncementReadStatus(id, !!announcement?.can_manage);
  const markRead = useMarkAnnouncementRead();
  const remove = useDeleteAnnouncement();

  const unread = !!announcement && !announcement.read_at;
  const { mutate: markAsRead } = markRead;
  useEffect(() => {
    if (unread) markAsRead(id);
  }, [unread, id, markAsRead]);

  const edit = async () => {
    if (announcement) await dialogs.open(CreateOrUpdateAnnouncementDialog, { announcement });
  };

  const handleDelete = async () => {
    if (!(await dialogs.confirm(t('announcements.delete.confirm'), { message: t('announcements.delete.description') })))
      return;
    await remove.mutateAsync(id);
    navigate('/announcements/list', { replace: true });
  };

  const appBar = (
    <AppBar
      className="!border-b !shadow-sm"
      title={t('announcements.detail.title')}
      primaryAction="back"
      navigateBackPath="/announcements/list"
      user={user}
      actions={
        announcement?.can_manage && (
          <Button variant="ghost" size="icon-lg" aria-label={t('announcements.detail.edit')} onClick={edit}>
            <Pencil />
          </Button>
        )
      }
    />
  );

  if (isLoading) {
    return (
      <div>
        {appBar}
        <div className="mx-auto flex max-w-2xl flex-col gap-3 p-3">
          <Skeleton className="h-64 w-full rounded-xl" />
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div>
        {appBar}
        <div className="p-3">
          <ListError
            title={t('announcements.loadError')}
            description={error.message}
            retryLabel={t('challenge.list.retry')}
            onRetry={() => refetch()}
          />
        </div>
      </div>
    );
  }

  if (!announcement) {
    return (
      <div>
        {appBar}
        <Empty className="mt-8">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <Megaphone />
            </EmptyMedia>
            <EmptyTitle>{t('announcements.detail.notFound')}</EmptyTitle>
            <EmptyDescription>{t('announcements.detail.notFoundDescription')}</EmptyDescription>
          </EmptyHeader>
        </Empty>
      </div>
    );
  }

  const created = new Date(announcement.created_at);
  const readCount = readers?.filter((reader) => reader.read_at).length ?? 0;

  return (
    <div>
      {appBar}
      {/* Pull down to see new comments, reactions and who has read it since the page opened. */}
      <PullToRefresh
        onRefresh={() => queryClient.invalidateQueries({ queryKey: announcementKeys.all, type: 'active' })}
      >
        <main
          className="mx-auto flex w-full max-w-2xl flex-col gap-3 p-3 pb-safe-bottom"
          style={{ paddingBottom: 'calc(2rem + env(safe-area-inset-bottom))' }}
        >
          <article className="flex flex-col gap-3 rounded-xl border bg-card p-4">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              {announcement.is_pinned && announcement.pinned_until && (
                <Badge variant="secondary">
                  <Pin />
                  {t('announcements.detail.pinnedUntil', {
                    date: format(new Date(announcement.pinned_until), 'dd.MM.'),
                  })}
                </Badge>
              )}
              <GroupTags groupIds={announcement.groups} />
            </div>
            <h1 className="text-xl leading-tight font-semibold break-words">{announcement.title}</h1>
            <div className="flex items-center gap-2.5">
              <Avatar size="sm">
                <AvatarImage src={announcement.author_avatar ?? undefined} alt={announcement.author_name ?? ''} />
                <AvatarFallback>{getInitials(announcement.author_name ?? '?')}</AvatarFallback>
              </Avatar>
              <div className="min-w-0 text-sm leading-tight">
                <div className="truncate font-medium">
                  {announcement.author_name ?? t('announcements.unknownAuthor')}
                </div>
                <div className="text-xs text-muted-foreground">
                  {format(created, 'dd.MM.yyyy, HH:mm')}
                  {announcement.edited_at && ` · ${t('announcements.detail.edited')}`}
                </div>
              </div>
            </div>
            {announcement.body && (
              <p className="text-sm leading-relaxed break-words whitespace-pre-wrap">
                <Linkified text={announcement.body} />
              </p>
            )}
            <AnnouncementImageGrid id={id} />
            <AnnouncementReactions id={id} />
          </article>

          {announcement.event && <LinkedEvent eventId={announcement.event} />}

          {announcement.can_manage && readers && (
            <button
              type="button"
              onClick={() => dialogs.open(ReadStatusDialog, { id })}
              className="flex w-full items-center gap-3 rounded-xl border bg-card p-3 text-left"
            >
              <Eye className="size-4 shrink-0 text-muted-foreground" />
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-medium">
                  {t('announcements.readStatus.title', { read: readCount, total: readers.length })}
                </span>
                <span className="block text-xs text-muted-foreground">{t('announcements.readStatus.onlyYou')}</span>
              </span>
              <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
            </button>
          )}

          <AnnouncementComments announcement={announcement} />

          {announcement.can_manage && (
            <DangerZone
              description={t('announcements.delete.description')}
              actionLabel={t('announcements.delete.action')}
              icon={<Trash2 />}
              loading={remove.isPending}
              onAction={handleDelete}
            />
          )}
        </main>
      </PullToRefresh>
    </div>
  );
};

const AnnouncementPage = () => {
  const { announcementId } = useParams();
  if (!announcementId) return <Navigate to="/announcements/list" />;
  // Own key: switching announcements on wide screens starts with fresh state.
  return <AnnouncementDetail key={announcementId} id={announcementId} />;
};

export default withProfiler(AnnouncementPage);
