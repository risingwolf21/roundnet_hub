import { Button, buttonVariants } from '@/components/ui/button';
import { Dialog, DialogClose, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { DialogProps } from '@/contexts/DialogsProvider';
import { cn } from '@/lib/utils';
import { ChevronLeft, ChevronRight, Download, X } from 'lucide-react';
import { KeyboardEvent, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

/** `title` replaces the "1 / 3" counter, e.g. with a person's name for a profile picture. */
type Payload = { images: { id: string; url: string }[]; index: number; title?: string };

const SWIPE_MIN_PX = 50;
// Photos are shown on black in both themes.
const CHROME_BUTTON = 'rounded-full bg-white/10 text-white hover:bg-white/20 hover:text-white';

/** Full-screen photo viewer: swipe or arrow keys to page, counter, download, close. */
export const ImageViewerDialog = ({
  payload: { images, index: start, title },
  open,
  onClose,
}: DialogProps<Payload>) => {
  const { t } = useTranslation();
  const [index, setIndex] = useState(start);
  const touchX = useRef<number | null>(null);
  const image = images[index];
  const go = (delta: number) => setIndex((previous) => Math.min(images.length - 1, Math.max(0, previous + delta)));

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'ArrowLeft') go(-1);
    if (event.key === 'ArrowRight') go(1);
  };

  return (
    <Dialog open={open} onOpenChange={(isOpen) => !isOpen && onClose(null)}>
      <DialogContent variant="fullscreen" className="bg-black text-white" onKeyDown={onKeyDown}>
        <header
          className="flex shrink-0 items-center gap-2 px-3 pb-2"
          style={{ paddingTop: 'calc(0.5rem + env(safe-area-inset-top))' }}
        >
          <DialogClose
            render={
              <Button variant="ghost" size="icon-lg" className={CHROME_BUTTON} aria-label={t('common.close')}>
                <X />
              </Button>
            }
          />
          <DialogTitle className="flex-1 text-center text-sm font-semibold">
            {title ?? t('announcements.images.counter', { index: index + 1, count: images.length })}
          </DialogTitle>
          <a
            href={`${image.url}${image.url.includes('?') ? '&' : '?'}download=`}
            target="_blank"
            rel="noreferrer"
            className={cn(buttonVariants({ variant: 'ghost', size: 'icon-lg' }), CHROME_BUTTON)}
            aria-label={t('announcements.images.download')}
          >
            <Download />
          </a>
        </header>
        <div
          className="relative flex min-h-0 flex-1 items-center justify-center"
          onTouchStart={(event) => (touchX.current = event.touches[0].clientX)}
          onTouchEnd={(event) => {
            if (touchX.current === null) return;
            const dx = event.changedTouches[0].clientX - touchX.current;
            touchX.current = null;
            if (Math.abs(dx) > SWIPE_MIN_PX) go(dx < 0 ? 1 : -1);
          }}
        >
          <img
            src={image.url}
            alt={t('announcements.images.alt', { index: index + 1 })}
            className="max-h-full max-w-full object-contain select-none"
          />
          {index > 0 && (
            <Button
              variant="ghost"
              size="icon-lg"
              className="absolute left-2 rounded-full bg-black/40 text-white hover:bg-black/60 hover:text-white"
              aria-label={t('announcements.images.previous')}
              onClick={() => go(-1)}
            >
              <ChevronLeft />
            </Button>
          )}
          {index < images.length - 1 && (
            <Button
              variant="ghost"
              size="icon-lg"
              className="absolute right-2 rounded-full bg-black/40 text-white hover:bg-black/60 hover:text-white"
              aria-label={t('announcements.images.next')}
              onClick={() => go(1)}
            >
              <ChevronRight />
            </Button>
          )}
        </div>
        <div
          className="flex shrink-0 justify-center gap-2 pt-3"
          style={{ paddingBottom: 'calc(1rem + env(safe-area-inset-bottom))' }}
          aria-hidden
        >
          {images.length > 1 &&
            images.map((image, position) => (
              <span
                key={image.id}
                className={cn('size-2 rounded-full', position === index ? 'bg-white' : 'bg-white/35')}
              />
            ))}
        </div>
      </DialogContent>
    </Dialog>
  );
};
