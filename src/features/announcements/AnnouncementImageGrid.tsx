import { Skeleton } from '@/components/ui/skeleton';
import { useDialogs } from '@/contexts/DialogsProvider';
import { cn } from '@/lib/utils';
import { useAnnouncementImages } from '@/tanstack/announcements';
import { useTranslation } from 'react-i18next';
import { ImageViewerDialog } from '@/components/ImageViewerDialog';

/** The announcement's images under its text: one full width, more in two columns (three: the first spans both rows). */
export const AnnouncementImageGrid = ({ id }: { id: string }) => {
  const { t } = useTranslation();
  const dialogs = useDialogs();
  const { data: images = [], isLoading } = useAnnouncementImages(id);

  if (isLoading) return <Skeleton className="aspect-video w-full rounded-lg" />;
  if (images.length === 0) return null;

  return (
    <div className={cn('grid gap-1', images.length > 1 && 'grid-cols-2')}>
      {images.map((image, index) => (
        <button
          key={image.id}
          type="button"
          className={cn(
            'overflow-hidden rounded-lg bg-muted',
            images.length === 1 ? 'max-h-96' : 'aspect-square',
            images.length === 3 && index === 0 && 'row-span-2 aspect-auto'
          )}
          aria-label={t('announcements.images.open', { index: index + 1, count: images.length })}
          onClick={() => dialogs.open(ImageViewerDialog, { images, index: index })}
        >
          <img src={image.url} alt="" loading="lazy" className="size-full object-cover" />
        </button>
      ))}
    </div>
  );
};
