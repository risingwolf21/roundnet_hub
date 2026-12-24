import { FieldHint, FormSection } from '@/features/events/dialogs/EventFormParts';
import { ImageIcon, Plus, X } from 'lucide-react';
import type { ChangeEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { type FormImage, MAX_IMAGES } from './useFormImages';

/** Small previews of the images, with a button to add more while there is room. */
export const ImagesSection = ({
  images,
  onAdd,
  onRemove,
}: {
  images: FormImage[];
  onAdd: (files: File[]) => void;
  onRemove: (key: string) => void;
}) => {
  const { t } = useTranslation();

  const addImages = (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []);
    // Emptied so that choosing the same file again is noticed.
    event.target.value = '';
    const room = MAX_IMAGES - images.length;
    if (files.length > room) toast.info(t('announcements.images.tooMany', { max: MAX_IMAGES }));
    onAdd(files.slice(0, room));
  };

  return (
    <FormSection icon={ImageIcon} title={t('announcements.images.title', { count: images.length, max: MAX_IMAGES })}>
      <div className="flex flex-wrap gap-2">
        {images.map((image, index) => (
          <div key={image.key} className="relative size-16 shrink-0 overflow-hidden rounded-lg bg-muted">
            <img
              src={image.url}
              alt={t('announcements.images.alt', { index: index + 1 })}
              className="size-full object-cover"
            />
            <button
              type="button"
              className="absolute top-0.5 right-0.5 flex size-6 items-center justify-center rounded-full bg-black/60 text-white"
              aria-label={t('announcements.images.remove', { index: index + 1 })}
              onClick={() => onRemove(image.key)}
            >
              <X className="size-3.5" />
            </button>
          </div>
        ))}
        {images.length < MAX_IMAGES && (
          <label className="flex size-16 shrink-0 cursor-pointer flex-col items-center justify-center gap-0.5 rounded-lg border border-dashed bg-muted/40 text-[11px] font-semibold focus-within:ring-2 focus-within:ring-ring">
            <Plus className="size-4" />
            {t('announcements.images.add')}
            <input
              id="announcement-images"
              type="file"
              accept="image/*"
              multiple
              className="sr-only"
              onChange={addImages}
            />
          </label>
        )}
      </div>
      {images.length === 0 && <FieldHint>{t('announcements.images.hint', { max: MAX_IMAGES })}</FieldHint>}
    </FormSection>
  );
};
