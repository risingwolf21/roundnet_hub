import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { useSwipeToClose } from '@/hooks/useSwipeToClose';
import { ReactNode, useSyncExternalStore } from 'react';

/** Bottom sheet with a handle and a compact title, dragged down to close like the Mehr panel. */
export const SwipeSheet = ({
  open,
  onClose,
  title,
  description,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: ReactNode;
}) => {
  const swipe = useSwipeToClose(onClose);
  const keyboard = useKeyboardArea(open);
  return (
    // The swipe offset stays during the close animation and is cleared once the sheet is gone.
    <Dialog
      open={open}
      onOpenChange={(isOpen) => !isOpen && onClose()}
      onOpenChangeComplete={(isOpen) => {
        if (!isOpen) swipe.reset();
      }}
    >
      <DialogContent
        variant="drawer"
        className="bg-background"
        style={{ ...swipe.style, ...keyboard }}
        {...swipe.handlers}
      >
        <div aria-hidden className="mx-auto mt-2.5 h-1 w-10 shrink-0 rounded-full bg-muted-foreground/30" />
        <div className="flex flex-col gap-3 overflow-y-auto overscroll-contain px-4 pt-3 pb-6">
          <div>
            <DialogTitle className="text-base font-bold">{title}</DialogTitle>
            {description && <DialogDescription className="mt-0.5 text-xs">{description}</DialogDescription>}
          </div>
          {children}
        </div>
      </DialogContent>
    </Dialog>
  );
};

/**
 * While the on-screen keyboard is open, iOS keeps a bottom-fixed sheet at the bottom of the page, behind the
 * keyboard. This lifts the sheet above it and fits it into the visible area.
 */
const subscribeViewport = (onChange: () => void) => {
  const vv = window.visualViewport;
  vv?.addEventListener('resize', onChange);
  vv?.addEventListener('scroll', onChange);
  return () => {
    vv?.removeEventListener('resize', onChange);
    vv?.removeEventListener('scroll', onChange);
  };
};
const coveredByKeyboard = () => {
  const vv = window.visualViewport;
  return vv ? Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop)) : 0;
};

function useKeyboardArea(open: boolean) {
  const covered = useSyncExternalStore(subscribeViewport, coveredByKeyboard);
  if (!open || covered === 0 || !window.visualViewport) return undefined;
  return { bottom: covered, maxHeight: window.visualViewport.height - 16 };
}
