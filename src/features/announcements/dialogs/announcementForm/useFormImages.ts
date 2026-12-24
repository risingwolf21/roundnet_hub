import type { Announcement, AnnouncementImage } from '@/repository/AnnouncementRepository';
import { useAnnouncementImages } from '@/tanstack/announcements';
import { useEffect, useRef, useState } from 'react';

export const MAX_IMAGES = 4;

/** A stored image, or a newly picked file shown from an object URL until it is saved. */
export type FormImage = { key: string; url: string; stored?: AnnouncementImage; file?: File };

/** The images in the form, and what saving has to keep, remove and upload. */
export const useFormImages = (announcement?: Announcement) => {
  const { data: storedImages = [] } = useAnnouncementImages(announcement?.id ?? '', !!announcement);
  // null until the images are changed: shows the stored ones as they load.
  const [changedImages, setChangedImages] = useState<FormImage[] | null>(null);
  const images: FormImage[] =
    changedImages ?? storedImages.map((stored) => ({ key: stored.id, url: stored.url, stored }));

  // Object URLs keep their file in memory until they are given back.
  const objectUrls = useRef<string[]>([]);
  useEffect(() => {
    const urls = objectUrls.current;
    return () => urls.forEach((url) => URL.revokeObjectURL(url));
  }, []);

  const add = (files: File[]) => {
    const added = files.map((file) => {
      const url = URL.createObjectURL(file);
      objectUrls.current.push(url);
      return { key: url, url, file };
    });
    setChangedImages([...images, ...added]);
  };

  const remove = (key: string) => setChangedImages(images.filter((image) => image.key !== key));

  const kept = images.flatMap((image) => image.stored ?? []);
  return {
    images,
    add,
    remove,
    changes: {
      kept,
      removed: storedImages.filter((stored) => !kept.some((image) => image.id === stored.id)),
      added: images.flatMap((image) => image.file ?? []),
    },
  };
};
