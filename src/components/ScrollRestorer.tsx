import { useLayoutEffect } from 'react';
import { useLocation, useNavigationType } from 'react-router';

// Page scroll positions by history entry.
const positions = new Map<string, number>();

/**
 * Like in native apps, going back lands where a page was left and a new page starts at the top.
 * React Router's ScrollRestoration restores only once, often before lazy pages and lists are tall enough.
 */
export const ScrollRestorer = () => {
  const { key } = useLocation();
  const navigationType = useNavigationType();

  useLayoutEffect(() => {
    history.scrollRestoration = 'manual';
    const top = navigationType === 'POP' ? positions.get(key) ?? 0 : 0;
    const listeners = new AbortController();
    window.addEventListener('scroll', () => positions.set(key, window.scrollY), { signal: listeners.signal });

    // Keep trying while the page grows (lazy pages, lists), until it is tall enough or the user scrolls themselves.
    const until = performance.now() + 2000;
    let frame = 0;
    const stop = () => cancelAnimationFrame(frame);
    const restore = () => {
      window.scrollTo(0, top);
      if (window.scrollY < top - 1 && performance.now() < until) frame = requestAnimationFrame(restore);
    };
    for (const type of ['touchstart', 'wheel', 'keydown']) window.addEventListener(type, stop, { signal: listeners.signal });
    restore();

    return () => {
      stop();
      listeners.abort();
    };
  }, [key, navigationType]);

  return null;
};
