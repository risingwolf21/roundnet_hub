import React, { useEffect, useRef, useState } from 'react';

/** How far (px) a panel must be dragged down to close, or how fast (px/ms) a shorter flick must be. */
export const SWIPE_CLOSE_DISTANCE = 96;
export const SWIPE_CLOSE_VELOCITY = 0.5;

/**
 * Lets a bottom panel be dragged down with a finger and closes it when let go far or fast enough,
 * like a native sheet. Spread `handlers` and `style` onto the panel. A drag only starts while the
 * panel's content is scrolled to the top, so scrolling inside it keeps working.
 */
export function useSwipeToClose(onClose: () => void) {
  const [offset, setOffset] = useState(0);
  const [dragging, setDragging] = useState(false);
  const start = useRef<{ y: number; time: number } | null>(null);

  // While the finger pulls the panel down, the browser must not also pull its content: iOS rubber-bands it and
  // Android stretches it, and that springs back up on release, so the closing panel seemed to bounce.
  // React's touch listeners are passive and can't prevent this, so a native one runs for the length of a drag.
  const blockPull = useRef((e: TouchEvent) => {
    if (start.current && e.touches[0].clientY > start.current.y) e.preventDefault();
  });
  const stopBlocking = () => document.removeEventListener('touchmove', blockPull.current);
  useEffect(() => () => document.removeEventListener('touchmove', blockPull.current), []);

  // Is anything between the finger and the panel scrolled away from the top? (The page behind doesn't count.)
  const scrolledDown = (e: React.TouchEvent) => {
    for (let el = e.target as HTMLElement | null; el; el = el.parentElement) {
      if (el.scrollTop > 0) return true;
      if (el === e.currentTarget) break;
    }
    return false;
  };

  const handlers = {
    onTouchStart: (e: React.TouchEvent) => {
      start.current = scrolledDown(e) ? null : { y: e.touches[0].clientY, time: e.timeStamp };
      setDragging(!!start.current);
      if (start.current) document.addEventListener('touchmove', blockPull.current, { passive: false });
    },
    onTouchMove: (e: React.TouchEvent) => {
      if (!start.current) return;
      setOffset(Math.max(0, e.touches[0].clientY - start.current.y));
    },
    onTouchEnd: (e: React.TouchEvent) => {
      if (!start.current) return;
      const velocity = offset / Math.max(1, e.timeStamp - start.current.time);
      start.current = null;
      stopBlocking();
      setDragging(false);
      // Closing keeps the offset, so the exit animation continues from where the finger let go.
      if (offset > SWIPE_CLOSE_DISTANCE || (offset > 24 && velocity > SWIPE_CLOSE_VELOCITY)) onClose();
      else setOffset(0);
    },
    onTouchCancel: () => {
      start.current = null;
      stopBlocking();
      setDragging(false);
      setOffset(0);
    },
  };

  const style: React.CSSProperties = {
    transform: offset ? `translateY(${offset}px)` : undefined,
    // Follow the finger directly; snap back with a short transition.
    transition: dragging ? 'none' : 'transform 200ms ease-out',
  };

  return { handlers, style, reset: () => setOffset(0) };
}
