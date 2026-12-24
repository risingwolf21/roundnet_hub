import { ImageViewerDialog } from '@/components/ImageViewerDialog';
import { useDialogs } from '@/contexts/DialogsProvider';
import { cn } from '@/lib/utils';
import { useTranslation } from 'react-i18next';

/**
 * Up to four images: one full width, more in two columns (three: the first spans both rows).
 * A tap opens them large.
 */
export const ImageGrid = ({ images }: { images: { id: string; url: string }[] }) => {
  const { t } = useTranslation();
  const dialogs = useDialogs();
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
