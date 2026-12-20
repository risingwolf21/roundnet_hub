import { captureException } from '@sentry/react';
import { createAsyncStoragePersister } from '@tanstack/query-async-storage-persister';
import { MutationCache, QueryCache, QueryClient } from '@tanstack/react-query';
import { persistQueryClient } from '@tanstack/react-query-persist-client';
import { EventsUserView } from '@/types/supabaseTypes';
import { userErrorMessage } from '@/lib/userError';
import { toast } from 'sonner';
import { del, get, set } from 'idb-keyval';

// How long cached data is kept on the device. Players who open the app only once or twice a week still see their
// data at once (it is always revalidated right after). gcTime must be at least as long, or the data is dropped early.
const CACHE_MAX_AGE = 1000 * 60 * 60 * 24 * 7;

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 60_000,
      gcTime: CACHE_MAX_AGE,
      refetchOnWindowFocus: false,
      retry: 1,
      networkMode: 'offlineFirst',
    },
    mutations: {
      // Writes must never be silently paused or blindly replayed: a paused mutation is lost on reload
      // and retrying non-idempotent inserts can create duplicates. Fail fast and surface the error.
      retry: 0,
      networkMode: 'always',
    },
  },
  mutationCache: new MutationCache({
    onError: (err, variables, context, mutation) => {
      if (!mutation.meta?.suppressErrorToast) {
        toast.error(userErrorMessage(err, 'errors.mutation'));
      }
      captureException(err, (scope) => {
        scope.setContext('mutation', {
          mutationId: mutation.mutationId,
          variables: mutation.state.variables,
        });
        if (mutation.options.mutationKey) {
          scope.setFingerprint(
            // Duplicate to prevent modification
            Array.from(mutation.options.mutationKey) as string[]
          );
        }
        scope.setExtra('variables', variables);
        scope.setExtra('context', context);
        return scope;
      });
    },
  }),
  queryCache: new QueryCache({
    onError: (err, query) => {
      if (!query.meta?.suppressErrorToast) toast.error(userErrorMessage(err, 'errors.query'));
      captureException(err, (scope) => {
        scope.setContext('query', { queryHash: query.queryHash });
        return scope;
      });
    },
  }),
});

export const attendanceMutationKey = ['events', 'attendance', 'update'];
export type AttendanceVariables = { user: User; event: EventsUserView; newState: EventAttendance };

// An answer queued offline and restored after a reload has no hook anymore; these defaults send it.
queryClient.setMutationDefaults(attendanceMutationKey, {
  // Imported on demand so the repository (and rrule) stay out of the start-up bundle.
  mutationFn: async ({ event, newState, user }: AttendanceVariables) => {
    const { EventRepository } = await import('@/repository/EventRepository');
    return EventRepository.updateAttendance(user.id, event.id!, newState);
  },
  // Only used by an answer restored after a reload; the hook brings its own onSettled.
  onSettled: () => queryClient.invalidateQueries({ queryKey: ['events'] }),
});

// IndexedDB instead of localStorage: no 5 MB limit and it doesn't block the page while saving.
const persister = createAsyncStoragePersister({
  storage: { getItem: get, setItem: set, removeItem: del },
});
// The cache used to live in localStorage; free that space.
try {
  window.localStorage.removeItem('REACT_QUERY_OFFLINE_CACHE');
} catch {
  // Storage unavailable: nothing to clean up.
}

const [, restorePromise] = persistQueryClient({
  queryClient,
  persister,
  maxAge: CACHE_MAX_AGE,
  // Kept across deployments so the app still shows data offline right after an update. Bump this when the shape of a
  // persisted query changes in a way the screens can't render.
  buster: '1',
  dehydrateOptions: {
    // Only persist confirmed server data, never pending/optimistic state.
    shouldDehydrateQuery: (query) => query.state.status === 'success' && !query.state.isInvalidated,
    // Answers queued offline (the only mutations that can pause) survive a reload and are sent once back online.
    shouldDehydrateMutation: (mutation) => mutation.state.isPaused,
  },
});

// Restored data is only a placeholder for a fast first paint; always revalidate it against the server.
restorePromise
  .then(() => queryClient.resumePausedMutations())
  .then(() => queryClient.invalidateQueries())
  .catch((error) => captureException(error));

declare global {
  interface Window {
    __TANSTACK_QUERY_CLIENT__: import('@tanstack/query-core').QueryClient;
  }
}

window.__TANSTACK_QUERY_CLIENT__ = queryClient;
