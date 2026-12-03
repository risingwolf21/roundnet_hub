import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { useSwipeToClose } from '@/hooks/useSwipeToClose';
import { ReactNode } from 'react';

/** Bottom sheet for the announcement pop-ups: handle, compact title, dragged down to close like the Mehr panel. */
export const AnnouncementSheet = ({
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
  return (
    // The swipe offset stays during the close animation and is cleared once the sheet is gone.
    <Dialog open={open} onOpenChange={(isOpen) => !isOpen && onClose()} onOpenChangeComplete={(isOpen) => { if (!isOpen) swipe.reset(); }}>
      <DialogContent variant="drawer" className="bg-background" style={swipe.style} {...swipe.handlers}>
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
