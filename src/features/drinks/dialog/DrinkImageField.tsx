import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { useDialogs } from '@/contexts/DialogsProvider';
import { readFile } from '@/utils';
import { Image, Trash2, UploadCloud } from 'lucide-react';
import { type ChangeEvent, lazy, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

const CropImageDialog = lazy(() => import('@/components/CropImageDialog'));

/** Lets the browser take the focus off the button before the crop dialog opens and takes it. */
const BLUR_MS = 10;
/** A closed dialog fades out for 300 ms; the buttons stay locked until it is gone. */
const DIALOG_CLOSED_MS = 350;

type Props = {
  image: string | null;
  onCropped: (imageDataUrl: string | null) => void;
  onRemove: () => void;
};

/** The picture of a drink, with buttons to choose (and crop) a new one or to remove it. */
export const DrinkImageField = ({ image, onCropped, onRemove }: Props) => {
  const { t } = useTranslation();
  const dialogs = useDialogs();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [isCropping, setIsCropping] = useState(false);

  const cropFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setIsCropping(true);
    try {
      const imageUrl = (await readFile(file)) as string;
      if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
      document.body.focus();
      await new Promise((resolve) => setTimeout(resolve, BLUR_MS));
      onCropped(await dialogs.open(CropImageDialog, { imageUrl }));
    } finally {
      setTimeout(() => {
        setIsCropping(false);
        // Emptied, so that choosing the same file again counts as a change.
        if (inputRef.current) inputRef.current.value = '';
      }, DIALOG_CLOSED_MS);
    }
  };

  return (
    <div className="flex flex-row gap-4">
      <Avatar className="size-12">
        <AvatarImage src={image ?? undefined} />
        <AvatarFallback>
          <Image />
        </AvatarFallback>
      </Avatar>
      <div className="flex items-center gap-2">
        <input ref={inputRef} type="file" accept="image/*" className="hidden" onChange={cropFile} />
        <Button
          type="button"
          disabled={isCropping}
          variant="outline"
          onClick={() => inputRef.current?.click()}
          className="flex items-center gap-2"
        >
          <UploadCloud />
          {t('drinks.edit.uploadImage')}
        </Button>
        <Button
          type="button"
          variant="ghost"
          disabled={isCropping}
          hidden={!image}
          onClick={onRemove}
          className="text-destructive"
        >
          <Trash2 />
        </Button>
      </div>
    </div>
  );
};
