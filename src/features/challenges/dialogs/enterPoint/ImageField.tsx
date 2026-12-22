import { Button } from '@/components/ui/button';
import { dataURLtoFile, readFile } from '@/utils';
import { Trash, UploadCloud } from 'lucide-react';
import { type ChangeEvent, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { v4 as uuid } from 'uuid';

export type PointImage = { dataUrl: string; fileName: string };

/** Pictures larger than this many bytes (1 MB) are saved as JPEG. */
const CONVERT_SIZE = 1_000_000;

/** An optional picture as proof. It is made smaller right after choosing it. */
export const ImageField = ({
  image,
  onChange,
  onError,
}: {
  image: PointImage | null;
  onChange: (image: PointImage | null) => void;
  onError: (message: string) => void;
}) => {
  const { t } = useTranslation();
  const fileInput = useRef<HTMLInputElement | null>(null);

  const chooseImage = async (event: ChangeEvent<HTMLInputElement>) => {
    const input = event.target;
    const file = input.files?.[0];
    if (!file) return;
    const original = await readFile(file);
    if (typeof original !== 'string') {
      onError(t('challenge.enterPoint.uploadError'));
      return;
    }
    // Emptied so that choosing the same file again is noticed.
    input.value = '';

    const fileName = uuid() + '.jpg';
    const { default: Compressor } = await import('compressorjs');
    new Compressor(dataURLtoFile(original, fileName), {
      convertSize: CONVERT_SIZE,
      success: async (compressed) => {
        const dataUrl = await readFile(compressed);
        if (dataUrl && typeof dataUrl === 'string') onChange({ dataUrl, fileName });
        else onError(t('challenge.enterPoint.compressError'));
      },
    });
  };

  if (!image) {
    return (
      <div className="flex justify-center">
        <div className="w-full">
          <input ref={fileInput} type="file" accept="image/*" className="hidden" onChange={chooseImage} />
          <Button
            type="button"
            variant="outline"
            onClick={() => fileInput.current?.click()}
            className="w-full flex items-center justify-center gap-2"
          >
            <UploadCloud className="h-5 w-5" />
            {t('challenge.enterPoint.uploadImage')}
          </Button>
        </div>
      </div>
    );
  }
  return (
    <>
      <div className="flex justify-center">
        <div className="flex gap-2">
          <Button variant="outline" className="relative">
            <input
              accept="image/*"
              type="file"
              className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
              onChange={chooseImage}
            />
            {t('challenge.enterPoint.change')}
          </Button>
          <Button variant="destructive" onClick={() => onChange(null)}>
            <Trash className="mr-2 h-4 w-4" />
            {t('challenge.enterPoint.remove')}
          </Button>
        </div>
      </div>
      <div className="flex justify-center mt-2">
        <img
          src={image.dataUrl}
          alt={t('challenge.enterPoint.selectedImage')}
          className="rounded-lg max-h-[200px] max-w-full object-contain border shadow-sm"
        />
      </div>
    </>
  );
};
