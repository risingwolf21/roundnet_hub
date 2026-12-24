import { ImageGrid } from '@/components/ImageGrid';
import { Skeleton } from '@/components/ui/skeleton';
import { useAnnouncementImages } from '@/tanstack/announcements';

/** The announcement's images under its text. */
export const AnnouncementImageGrid = ({ id }: { id: string }) => {
  const { data: images = [], isLoading } = useAnnouncementImages(id);

  if (isLoading) return <Skeleton className="aspect-video w-full rounded-lg" />;
  if (images.length === 0) return null;
  return <ImageGrid images={images} />;
};
