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
  // The finger's start and its recent positions (offset + time). Kept in a ref, not read from `offset`: a fast
  // finger lifts before React has rendered the last move, so that state can be stale on release.
  const start = useRef<{ y: number; moves: { offset: number; time: number }[] } | null>(null);

  // While the finger pulls the panel down, the browser must not also pull its content: iOS rubber-bands it and
  // Android stretches it, and that springs back up on release, so the closing panel seemed to bounce.
  // React's touch listeners are passive and can't prevent this, so a native one runs for the length of a drag.
  const blockPull = useRef((event: TouchEvent) => {
    if (start.current && event.touches[0].clientY > start.current.y) event.preventDefault();
  });
  const stopBlocking = () => document.removeEventListener('touchmove', blockPull.current);
  useEffect(() => () => document.removeEventListener('touchmove', blockPull.current), []);

  // Is anything between the finger and the panel scrolled away from the top? (The page behind doesn't count.)
  const scrolledDown = (event: React.TouchEvent) => {
    for (let el = event.target as HTMLElement | null; el; el = el.parentElement) {
      if (el.scrollTop > 0) return true;
      if (el === event.currentTarget) break;
    }
    return false;
  };

  const handlers = {
    onTouchStart: (event: React.TouchEvent) => {
      start.current = scrolledDown(event)
        ? null
        : { y: event.touches[0].clientY, moves: [{ offset: 0, time: event.timeStamp }] };
      setDragging(!!start.current);
      if (start.current) document.addEventListener('touchmove', blockPull.current, { passive: false });
    },
    onTouchMove: (event: React.TouchEvent) => {
      if (!start.current) return;
      const move = { offset: Math.max(0, event.touches[0].clientY - start.current.y), time: event.timeStamp };
      // Only the last 100 ms count for the speed, like a native sheet: a pause before the flick must not slow it down.
      start.current.moves = [...start.current.moves.filter((candidate) => candidate.time >= move.time - 100), move];
      setOffset(move.offset);
    },
    onTouchEnd: (event: React.TouchEvent) => {
      if (!start.current) return;
      const { moves } = start.current;
      const distance = moves[moves.length - 1].offset;
      const velocity = (distance - moves[0].offset) / Math.max(1, event.timeStamp - moves[0].time);
      start.current = null;
      stopBlocking();
      setDragging(false);
      // Closing keeps the offset, so the exit animation continues from where the finger let go.
      if (distance > SWIPE_CLOSE_DISTANCE || (distance > 24 && velocity > SWIPE_CLOSE_VELOCITY)) onClose();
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
