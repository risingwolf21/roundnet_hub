import { useDialogs } from '@/contexts/DialogsProvider';
import { useAnnouncementReadStatus } from '@/tanstack/announcements';
import { ChevronRight, Eye } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { ReadStatusDialog } from '../dialogs/ReadStatusDialog';

/** How many people have read the announcement; a tap shows who. Only for those who manage it. */
export const ReadStatusButton = ({ id }: { id: string }) => {
  const { t } = useTranslation();
  const dialogs = useDialogs();
  const { data: readers } = useAnnouncementReadStatus(id, true);
  if (!readers) return null;
  const readCount = readers.filter((reader) => reader.read_at).length;
  return (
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
  );
};
