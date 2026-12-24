import { ListError, ListSkeleton, SegmentedControl } from '@/components/list/ListParts';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { DialogProps } from '@/contexts/DialogsProvider';
import { useAnnouncementReadStatus } from '@/tanstack/announcements';
import { getInitials } from '@/utils';
import { format } from 'date-fns';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { SwipeSheet } from '@/components/SwipeSheet';

/** Who of the audience has opened the announcement. Only the author and its groups' admins get here. */
export const ReadStatusDialog = ({ payload: { id }, open, onClose }: DialogProps<{ id: string }>) => {
  const { t } = useTranslation();
  const { data: readers = [], isLoading, error, refetch } = useAnnouncementReadStatus(id, true);
  const [tab, setTab] = useState<'read' | 'unread'>('read');

  const read = readers.filter((reader) => reader.read_at);
  const unread = readers.filter((reader) => !reader.read_at);
  const shown = tab === 'read' ? read : unread;

  return (
    <SwipeSheet
      open={open}
      onClose={() => onClose(null)}
      title={t('announcements.readStatus.title', { read: read.length, total: readers.length })}
      description={t('announcements.readStatus.privacy')}
    >
      <SegmentedControl
        ariaLabel={t('announcements.readStatus.title', { read: read.length, total: readers.length })}
        value={tab}
        onChange={setTab}
        options={[
          { value: 'read', label: t('announcements.readStatus.read'), count: read.length },
          { value: 'unread', label: t('announcements.readStatus.unread'), count: unread.length },
        ]}
      />
      {isLoading && <ListSkeleton rows={3} />}
      {error && (
        <ListError
          title={t('announcements.readStatus.loadError')}
          description={error.message}
          retryLabel={t('challenge.list.retry')}
          onRetry={() => refetch()}
        />
      )}
      {!isLoading && !error && shown.length === 0 && (
        <p className="py-6 text-center text-sm text-muted-foreground">{t('announcements.readStatus.nobody')}</p>
      )}
      <ul className="flex flex-col">
        {shown.map((entry) => (
          <li key={entry.user_id} className="flex items-center gap-3 py-2">
            <Avatar size="sm">
              <AvatarImage src={entry.avatar_url ?? undefined} alt={entry.display_name} />
              <AvatarFallback>{getInitials(entry.display_name)}</AvatarFallback>
            </Avatar>
            <span className="min-w-0 flex-1 truncate text-sm">{entry.display_name}</span>
            {entry.read_at && (
              <span className="text-xs text-muted-foreground tabular-nums">
                {format(new Date(entry.read_at), 'dd.MM. HH:mm')}
              </span>
            )}
          </li>
        ))}
      </ul>
    </SwipeSheet>
  );
};
