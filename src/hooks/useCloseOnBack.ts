import { useEffect, useRef, useState } from 'react';

// Not in TypeScript's DOM types yet (Chromium 126+).
declare class CloseWatcher {
  onclose: (() => void) | null;
  destroy(): void;
}

interface RootProps<Details> {
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean, details: Details) => void;
}

/**
 * Makes Android's back button or gesture close an open dialog or sheet, like it does in native apps,
 * instead of leaving the page underneath. Spread the result onto a base-ui dialog root.
 */
export function useCloseOnBack<Details>({ open, defaultOpen, onOpenChange }: RootProps<Details>) {
  const actionsRef = useRef<{ close: () => void; unmount: () => void } | null>(null);
  const [uncontrolledOpen, setUncontrolledOpen] = useState(defaultOpen ?? false);
  const isOpen = open ?? uncontrolledOpen;
  // Set as soon as the dialog starts closing, before the effect below tears the watcher down.
  const closingRef = useRef(false);

  useEffect(() => {
    if (!isOpen || typeof CloseWatcher === 'undefined') return;
    closingRef.current = false;
    const watcher = new CloseWatcher();
    // On desktop, Escape also reaches the watcher after the dialog has closed itself.
    watcher.onclose = () => !closingRef.current && actionsRef.current?.close();
    return () => watcher.destroy();
  }, [isOpen]);

  return {
    actionsRef,
    onOpenChange: (next: boolean, details: Details) => {
      closingRef.current = !next;
      setUncontrolledOpen(next);
      onOpenChange?.(next, details);
    },
  };
}
