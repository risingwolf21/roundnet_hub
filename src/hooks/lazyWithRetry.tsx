import * as React from 'react';

function isChunkError(err: unknown) {
  const msg = (err as any)?.message ?? '';
  // Safari iOS reports lazy-load failures as "Importing a module script failed." instead of
  // the Chromium-style "Failed to fetch dynamically imported module" — include both variants.
  // A chunk deleted by a deploy is answered with index.html (hosting rewrite), which Safari reports
  // as "'text/html' is not a valid JavaScript MIME type for module script".
  // Firefox reports "error loading dynamically imported module".
  return /ChunkLoadError|Loading chunk \d+ failed|Failed to fetch dynamically imported module|error loading dynamically imported module|Importing a module script failed|Importing .*chunk.*failed|is not a valid JavaScript MIME type/i.test(
    msg
  );
}

// The clear-caches-and-reload below runs at most once a minute: if a chunk still fails right after
// that reload, the error goes to the error boundary instead of reloading forever.
const LAST_RELOAD_KEY = 'chunk-reload-at';

function mayReload() {
  try {
    if (Date.now() - Number(sessionStorage.getItem(LAST_RELOAD_KEY) ?? 0) < 60_000) return false;
    sessionStorage.setItem(LAST_RELOAD_KEY, String(Date.now()));
  } catch {
    // Storage unavailable: reload anyway, as before.
  }
  return true;
}

export function lazyWithRetry<T extends React.ComponentType<any>>(
  loader: () => Promise<{ default: T }>,
  opts: { retries?: number; delayMs?: number; onFinalFail?: (err: any) => void } = {}
) {
  const { retries = 2, delayMs = 400, onFinalFail } = opts;

  return React.lazy(
    () =>
      new Promise<{ default: T }>((resolve, reject) => {
        const attempt = async (attemptNumber: number) => {
          loader()
            .then(resolve)
            .catch(async (err) => {
              if (isChunkError(err) && attemptNumber > 0) {
                setTimeout(() => attempt(attemptNumber - 1), delayMs);
              } else if (isChunkError(err) && mayReload()) {
                // All retries exhausted and it's a chunk error
                // Clear caches and reload the page to get fresh modules
                try {
                  const keys = await caches?.keys?.();
                  await Promise.all((keys || []).map((key) => caches.delete(key)));
                } catch (cacheErr) {
                  // Silently handle cache API errors (especially on iOS Safari)
                  // but still proceed with page reload
                  console.warn('Failed to clear caches:', cacheErr);
                }
                // Reload the page to get fresh modules after cache clearing
                window.location.reload();
              } else {
                onFinalFail?.(err);
                reject(err);
              }
            });
        };
        attempt(retries);
      })
  );
}
