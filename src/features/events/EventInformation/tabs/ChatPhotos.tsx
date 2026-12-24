import { ImageGrid } from '@/components/ImageGrid';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import { useCommentPhotos } from '@/tanstack/eventChat';
import { Camera, X } from 'lucide-react';
import { type ChangeEvent, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';

/** Same limit as in the database (event_comments_images_check). */
const MAX_PHOTOS = 4;

/** The photos of a sent message. */
export const MessagePhotos = ({ paths }: { paths: string[] }) => {
  const { data: photos = [], isLoading } = useCommentPhotos(paths);
  if (isLoading) return <Skeleton className="aspect-video w-full rounded-lg" />;
  if (photos.length === 0) return null;
  return <ImageGrid images={photos} />;
};

type PickedPhoto = { url: string; file: File };

/** The photos picked for the next message, shown from object URLs until it is sent. */
export const usePickedPhotos = () => {
  const [photos, setPhotos] = useState<PickedPhoto[]>([]);

  // Object URLs keep their file in memory until they are given back.
  const objectUrls = useRef<string[]>([]);
  useEffect(() => {
    const urls = objectUrls.current;
    return () => urls.forEach((url) => URL.revokeObjectURL(url));
  }, []);

  const add = (files: File[]) => {
    const added = files.map((file) => ({ url: URL.createObjectURL(file), file }));
    objectUrls.current.push(...added.map((photo) => photo.url));
    setPhotos([...photos, ...added]);
  };

  return {
    photos,
    add,
    remove: (url: string) => setPhotos(photos.filter((photo) => photo.url !== url)),
    clear: () => setPhotos([]),
  };
};

export type PickedPhotos = ReturnType<typeof usePickedPhotos>;

/** Camera button left of the message field; on a phone it offers the camera and the photo library. */
export const PhotoButton = ({ picked, disabled }: { picked: PickedPhotos; disabled: boolean }) => {
  const { t } = useTranslation();
  const input = useRef<HTMLInputElement>(null);

  const addPhotos = (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []);
    // Emptied so that choosing the same file again is noticed.
    event.target.value = '';
    const room = MAX_PHOTOS - picked.photos.length;
    if (files.length > room) toast.info(t('events.commentsTab.tooManyPhotos', { max: MAX_PHOTOS }));
    picked.add(files.slice(0, room));
  };

  return (
    <>
      <input
        ref={input}
        id="comment-photos"
        type="file"
        accept="image/*"
        multiple
        hidden
        aria-label={t('events.commentsTab.addPhotos')}
        onChange={addPhotos}
      />
      <Button
        type="button"
        variant="outline"
        size="icon-lg"
        className="size-11 shrink-0"
        aria-label={t('events.commentsTab.addPhotos')}
        disabled={disabled || picked.photos.length === MAX_PHOTOS}
        onClick={() => input.current?.click()}
      >
        <Camera />
      </Button>
    </>
  );
};

/** Small previews above the message field; faded while they are being sent. */
export const PhotoPreviews = ({ picked, sending }: { picked: PickedPhotos; sending: boolean }) => {
  const { t } = useTranslation();
  if (picked.photos.length === 0) return null;
  return (
    <div className={cn('flex flex-wrap gap-2', sending && 'opacity-50')}>
      {picked.photos.map(({ url }, index) => (
        <div key={url} className="relative size-16 shrink-0 overflow-hidden rounded-lg bg-muted">
          <img src={url} alt={t('announcements.images.alt', { index: index + 1 })} className="size-full object-cover" />
          <button
            type="button"
            className="absolute top-0.5 right-0.5 flex size-6 items-center justify-center rounded-full bg-black/60 text-white"
            aria-label={t('announcements.images.remove', { index: index + 1 })}
            disabled={sending}
            onClick={() => picked.remove(url)}
          >
            <X className="size-3.5" />
          </button>
        </div>
      ))}
    </div>
  );
};
