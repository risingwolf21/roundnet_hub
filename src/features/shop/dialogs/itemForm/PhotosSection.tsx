import { FieldHint, FormSection, ToggleRow } from '@/features/events/dialogs/EventFormParts';
import { cn } from '@/lib/utils';
import { shopFileUrl, ShopItem } from '@/repository/ShopRepository';
import { FileText, ImageIcon, Plus, X } from 'lucide-react';
import { ChangeEvent, useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { FormImage, ItemSectionProps } from './itemForm';

const MAX_IMAGES = 6;

/** The photos, the first one being the cover, and the optional size chart. */
export const PhotosSection = ({ form, changeForm, problems, item }: ItemSectionProps & { item?: ShopItem }) => {
  const { t } = useTranslation();
  const createPreview = useFilePreviews();

  const addImages = (event: ChangeEvent<HTMLInputElement>) => {
    const files = takeFiles(event);
    const freePlaces = MAX_IMAGES - form.images.length;
    if (files.length > freePlaces) toast.info(t('shop.form.tooManyImages', { max: MAX_IMAGES }));
    const added = files.slice(0, freePlaces).map((file) => {
      const url = createPreview(file);
      return { key: url, url, file };
    });
    changeForm({ images: [...form.images, ...added] });
  };

  const removeImage = (key: string) => changeForm({ images: form.images.filter((image) => image.key !== key) });

  return (
    <FormSection icon={ImageIcon} title={t('shop.form.photos', { count: form.images.length, max: MAX_IMAGES })}>
      <div className="flex flex-wrap gap-2">
        {form.images.map((image, index) => (
          <Photo key={image.key} image={image} number={index + 1} onRemove={() => removeImage(image.key)} />
        ))}
        {form.images.length < MAX_IMAGES && (
          <label className="flex size-16 shrink-0 cursor-pointer flex-col items-center justify-center gap-0.5 rounded-lg border border-dashed bg-muted/40 text-[11px] font-semibold focus-within:ring-2 focus-within:ring-ring">
            <Plus className="size-4" />
            {t('shop.form.addPhoto')}
            <input
              id="shop-item-photos"
              type="file"
              accept="image/*"
              multiple
              className="sr-only"
              onChange={addImages}
            />
          </label>
        )}
      </div>
      <FieldHint>{t('shop.form.photosHint')}</FieldHint>
      <SizeChartField form={form} changeForm={changeForm} problems={problems} item={item} />
    </FormSection>
  );
};

/** Makes URLs to show picked files, and frees them when the form closes. */
const useFilePreviews = () => {
  const urls = useRef<string[]>([]);
  useEffect(() => {
    const createdUrls = urls.current;
    return () => createdUrls.forEach((url) => URL.revokeObjectURL(url));
  }, []);

  return (file: File) => {
    const url = URL.createObjectURL(file);
    urls.current.push(url);
    return url;
  };
};

/** The picked files. Empties the input, so that the same file can be picked again. */
const takeFiles = (event: ChangeEvent<HTMLInputElement>) => {
  const files = Array.from(event.target.files ?? []);
  event.target.value = '';
  return files;
};

const Photo = ({ image, number, onRemove }: { image: FormImage; number: number; onRemove: () => void }) => {
  const { t } = useTranslation();
  return (
    <div className="relative size-16 shrink-0 overflow-hidden rounded-lg bg-muted">
      <img src={image.url} alt={t('shop.form.photoAlt', { index: number })} className="size-full object-cover" />
      <button
        type="button"
        className="absolute top-0.5 right-0.5 flex size-6 items-center justify-center rounded-full bg-black/60 text-white"
        aria-label={t('shop.form.removePhoto', { index: number })}
        onClick={onRemove}
      >
        <X className="size-3.5" />
      </button>
    </div>
  );
};

const SizeChartField = ({ form, changeForm, problems, item }: ItemSectionProps & { item?: ShopItem }) => {
  const { t } = useTranslation();
  const isMissing = problems.includes('sizeChart');
  const storedPath = item?.size_chart_path;
  const hasSizeChart = !!form.sizeChart || !!storedPath;

  const pickFile = (event: ChangeEvent<HTMLInputElement>) => {
    const [file] = takeFiles(event);
    if (file) changeForm({ sizeChart: file });
  };

  return (
    <ToggleRow
      id="shop-item-size-chart"
      title={t('shop.form.sizeChart')}
      description={t('shop.form.sizeChartHint')}
      checked={form.sizeChartOn}
      onCheckedChange={(sizeChartOn) => changeForm({ sizeChartOn })}
    >
      <div className="flex flex-wrap items-center gap-2">
        {form.sizeChart && (
          <span className="flex min-w-0 items-center gap-2 text-sm">
            <FileText className="size-4 shrink-0" />
            <span className="truncate">{form.sizeChart.name}</span>
          </span>
        )}
        {!form.sizeChart && storedPath && (
          <a
            href={shopFileUrl(storedPath)}
            target="_blank"
            rel="noreferrer"
            className="flex items-center gap-2 text-sm underline"
          >
            <FileText className="size-4" />
            {t('shop.item.sizeChart')}
          </a>
        )}
        <label
          className={cn(
            'inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border bg-background px-3 text-sm font-medium focus-within:ring-2 focus-within:ring-ring',
            isMissing && 'border-destructive'
          )}
        >
          <Plus className="size-4" />
          {hasSizeChart ? t('shop.form.replaceSizeChart') : t('shop.form.uploadSizeChart')}
          <input
            id="shop-item-size-chart-file"
            type="file"
            accept="image/*,application/pdf"
            className="sr-only"
            onChange={pickFile}
          />
        </label>
      </div>
      {isMissing && <FieldHint error>{t('shop.form.sizeChartRequired')}</FieldHint>}
    </ToggleRow>
  );
};
