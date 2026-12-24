import { DangerZone } from '@/components/DangerZone';
import { ListError } from '@/components/list/ListParts';
import { PullToRefresh } from '@/components/PullToRefresh';
import { AppBar } from '@/components/ui/appbar';
import { Button } from '@/components/ui/button';
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty';
import { Skeleton } from '@/components/ui/skeleton';
import { useDialogs } from '@/contexts/DialogsProvider';
import { queryClient } from '@/lib/queryClient';
import {
  announcementKeys,
  useAnnouncement,
  useDeleteAnnouncement,
  useMarkAnnouncementRead,
} from '@/tanstack/announcements';
import { withProfiler } from '@sentry/react';
import { Megaphone, Pencil, Trash2 } from 'lucide-react';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Navigate, useNavigate, useParams } from 'react-router';
import { useGrants } from '../auth/GrantsContext';
import { AnnouncementComments } from './AnnouncementComments';
import { CreateOrUpdateAnnouncementDialog } from './dialogs/CreateOrUpdateAnnouncementDialog';
import { AnnouncementArticle } from './page/AnnouncementArticle';
import { LinkedEvent } from './page/LinkedEvent';
import { ReadStatusButton } from './page/ReadStatusButton';

const AnnouncementPage = () => {
  const { announcementId } = useParams();
  if (!announcementId) return <Navigate to="/announcements/list" />;
  // Own key: switching announcements on wide screens starts with fresh state.
  return <AnnouncementDetail key={announcementId} id={announcementId} />;
};

export default withProfiler(AnnouncementPage);

const AnnouncementDetail = ({ id }: { id: string }) => {
  const { t } = useTranslation();
  const { user } = useGrants();
  const dialogs = useDialogs();
  const navigate = useNavigate();
  const { data: announcement, isLoading, error, refetch } = useAnnouncement(id);
  const remove = useDeleteAnnouncement();
  useMarkAsRead(id, !!announcement && !announcement.read_at);

  const edit = async () => {
    if (announcement) await dialogs.open(CreateOrUpdateAnnouncementDialog, { announcement });
  };

  const confirmAndDelete = async () => {
    const confirmed = await dialogs.confirm(t('announcements.delete.confirm'), {
      message: t('announcements.delete.description'),
    });
    if (!confirmed) return;
    await remove.mutateAsync(id);
    navigate('/announcements/list', { replace: true });
  };

  const content = () => {
    if (isLoading) {
      return (
        <div className="mx-auto flex max-w-2xl flex-col gap-3 p-3">
          <Skeleton className="h-64 w-full rounded-xl" />
        </div>
      );
    }
    if (error) {
      return (
        <div className="p-3">
          <ListError
            title={t('announcements.loadError')}
            description={error.message}
            retryLabel={t('challenge.list.retry')}
            onRetry={() => refetch()}
          />
        </div>
      );
    }
    if (!announcement) return <NotFound />;
    return (
      // Pull down to see new comments, reactions and who has read it since the page opened.
      <PullToRefresh
        onRefresh={() => queryClient.invalidateQueries({ queryKey: announcementKeys.all, type: 'active' })}
      >
        <main
          className="mx-auto flex w-full max-w-2xl flex-col gap-3 p-3 pb-safe-bottom"
          style={{ paddingBottom: 'calc(2rem + env(safe-area-inset-bottom))' }}
        >
          <AnnouncementArticle announcement={announcement} />
          {announcement.event && <LinkedEvent eventId={announcement.event} />}
          {announcement.can_manage && <ReadStatusButton id={id} />}
          <AnnouncementComments announcement={announcement} />
          {announcement.can_manage && (
            <DangerZone
              description={t('announcements.delete.description')}
              actionLabel={t('announcements.delete.action')}
              icon={<Trash2 />}
              loading={remove.isPending}
              onAction={confirmAndDelete}
            />
          )}
        </main>
      </PullToRefresh>
    );
  };

  return (
    <div>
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
      {content()}
    </div>
  );
};

const useMarkAsRead = (id: string, isUnread: boolean) => {
  const { mutate: markAsRead } = useMarkAnnouncementRead();
  useEffect(() => {
    if (isUnread) markAsRead(id);
  }, [isUnread, id, markAsRead]);
};

const NotFound = () => {
  const { t } = useTranslation();
  return (
    <Empty className="mt-8">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <Megaphone />
        </EmptyMedia>
        <EmptyTitle>{t('announcements.detail.notFound')}</EmptyTitle>
        <EmptyDescription>{t('announcements.detail.notFoundDescription')}</EmptyDescription>
      </EmptyHeader>
    </Empty>
  );
};
