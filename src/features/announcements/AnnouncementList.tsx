import { ListError, ListSectionHeader, ListSkeleton, sideBar, SideBarTone } from '@/components/list/ListParts';
import { PullToRefresh } from '@/components/PullToRefresh';
import { AppBar } from '@/components/ui/appbar';
import { Button } from '@/components/ui/button';
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty';
import { Item, ItemContent, ItemDescription, ItemTitle } from '@/components/ui/item';
import { useDialogs } from '@/contexts/DialogsProvider';
import { Has } from '@/hooks/useGrants';
import { cn } from '@/lib/utils';
import { Announcement } from '@/repository/AnnouncementRepository';
import { useAnnouncements, useAnnouncementThumbnails } from '@/tanstack/announcements';
import { withProfiler } from '@sentry/react';
import { formatDistanceToNow } from 'date-fns';
import { Megaphone, Pin, Plus } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { useGrants } from '../auth/GrantsContext';
import { GroupTags } from './AnnouncementParts';
import { CreateOrUpdateAnnouncementDialog } from './dialogs/CreateOrUpdateAnnouncementDialog';

const barTone = (announcement: Announcement): SideBarTone => {
  if (announcement.is_pinned) return 'primary';
  return announcement.is_new ? 'info' : 'neutral';
};

const AnnouncementRow = ({
  announcement,
  thumbnail,
  selected,
  onClick,
}: {
  announcement: Announcement;
  thumbnail?: string;
  selected: boolean;
  onClick: () => void;
}) => {
  const { t } = useTranslation();
  return (
    <Item
      variant="outline"
      aria-current={selected || undefined}
      className={cn(sideBar(barTone(announcement)), selected && 'bg-primary/5 ring-1 ring-primary/40')}
      onClick={onClick}
    >
      <ItemContent>
        <ItemTitle className="w-full">
          {announcement.is_new && (
            <span className="size-2 shrink-0 rounded-full bg-primary" aria-label={t('announcements.new')} />
          )}
          {announcement.is_pinned && (
            <Pin className="size-3.5 shrink-0 text-primary" aria-label={t('announcements.pinned')} />
          )}
          <span className={cn('line-clamp-2', !announcement.is_new && 'font-normal')}>{announcement.title}</span>
        </ItemTitle>
        {announcement.body && <ItemDescription className="line-clamp-2">{announcement.body}</ItemDescription>}
        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
          <GroupTags groupIds={announcement.groups} />
          <span>
            {announcement.author_name ?? t('announcements.unknownAuthor')} ·{' '}
            {formatDistanceToNow(new Date(announcement.created_at), { addSuffix: true })}
          </span>
        </div>
      </ItemContent>
      {thumbnail && (
        <img
          src={thumbnail}
          alt=""
          loading="lazy"
          className="size-14 shrink-0 self-start rounded-md bg-muted object-cover"
        />
      )}
    </Item>
  );
};

/** `selectedId` marks the announcement open next to the list on wide screens. */
const AnnouncementListPage = ({ selectedId }: { selectedId?: string }) => {
  const { t } = useTranslation();
  const { user } = useGrants();
  const dialogs = useDialogs();
  const navigate = useNavigate();
  const { data: announcements = [], error, isLoading, refetch } = useAnnouncements();
  const { data: thumbnails } = useAnnouncementThumbnails();

  const pinned = announcements.filter((announcement) => announcement.is_pinned);
  const fresh = announcements.filter((announcement) => !announcement.is_pinned && announcement.is_new);
  const rest = announcements.filter((announcement) => !announcement.is_pinned && !announcement.is_new);

  const create = async () => {
    const id = await dialogs.open(CreateOrUpdateAnnouncementDialog, {});
    if (id) navigate(`/announcements/${id}`);
  };

  const section = (title: string, list: Announcement[], icon?: React.ReactNode) =>
    list.length > 0 && (
      <section className="flex flex-col gap-2">
        <ListSectionHeader icon={icon} title={title} count={list.length} />
        {list.map((announcement) => (
          <AnnouncementRow
            key={announcement.id}
            announcement={announcement}
            thumbnail={thumbnails?.[announcement.id]}
            selected={announcement.id === selectedId}
            onClick={() => navigate(`/announcements/${announcement.id}`)}
          />
        ))}
      </section>
    );

  return (
    <div>
      <AppBar
        className="!border-b !shadow-sm"
        title={t('navigation.announcements')}
        user={user}
        actions={
          <Has perm={['announcements.create', 'supabase.admin']} any>
            <Button variant="ghost" size="icon-lg" aria-label={t('announcements.create')} onClick={create}>
              <Plus />
            </Button>
          </Has>
        }
      />
      <main className="flex-1 size-full pb-safe-bottom">
        <PullToRefresh
          onRefresh={async () => {
            await refetch();
          }}
        >
          <div
            className="flex flex-col gap-2 p-2"
            style={{ paddingBottom: 'calc(2rem + env(safe-area-inset-bottom))' }}
          >
            {isLoading && <ListSkeleton rows={4} />}

            {!isLoading && error && (
              <ListError
                title={t('announcements.loadError')}
                description={error.message}
                retryLabel={t('challenge.list.retry')}
                onRetry={() => refetch()}
              />
            )}

            {!isLoading && !error && announcements.length === 0 && (
              <Empty className="mt-8">
                <EmptyHeader>
                  <EmptyMedia variant="icon">
                    <Megaphone />
                  </EmptyMedia>
                  <EmptyTitle>{t('announcements.empty')}</EmptyTitle>
                  <EmptyDescription>{t('announcements.emptyDescription')}</EmptyDescription>
                </EmptyHeader>
              </Empty>
            )}

            {!isLoading && !error && (
              <>
                {section(t('announcements.pinned'), pinned, <Pin />)}
                {section(t('announcements.new'), fresh)}
                {section(t('announcements.earlier'), rest)}
              </>
            )}
          </div>
        </PullToRefresh>
      </main>
    </div>
  );
};

export default withProfiler(AnnouncementListPage);
