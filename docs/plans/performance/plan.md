# Faster app start and requests: decisions

Research: [research.md](research.md). Decided with Karl on 2026-12-19: build all recommendations except #11.

| # | Recommendation | Decision | Built in |
|---|---|---|---|
| 1 | Persisted query cache | 7 days, in IndexedDB (`idb-keyval`), `gcTime` = `maxAge` | PR 222 |
| 2 | RLS once per query | `events`, attendance, memberships (PR 222), `event_group` (follow-up PR) | PR 222 + follow-up |
| 3 | Start-up waterfall | Grants and `app_config` start from the session's user id; layout/home code preloaded; upcoming events and unread count prefetched (follow-up PR, loaded on demand so the start bundle stays the same) | PR 222 + follow-up |
| 4 | Service worker | `NetworkFirst` with a 3 s timeout, offline fallback to the precached app shell | PR 222 |
| 5 | Notifications | List capped at the newest 100, unread count as a `head` count query, `(user, created_at desc)` index (follow-up). "Trial expired" is looked up on its own, so it doesn't depend on the cap | PR 222 + follow-up |
| 6 | Language files | Only the active language is downloaded; English needs no German fallback (same keys, unit test) | PR 222 + follow-up |
| 7 | `loadedOnStartup` barrels | Barrel-aware `manualChunks` | PR 222 |
| 8 | Duplicate `getUser()` | Removed | PR 222 |
| 9 | Sentry tracing | `tracesSampleRate` 0.1 | PR 222 |
| 10 | `rrule` | Dynamic import | PR 222 |
| 11 | Immutable `/assets` header | **Dropped**: the catch-all rewrite would serve `index.html` for deleted chunks, and an immutable header would cache that | — |
| 12 | PostgREST schema cache reloads | Not investigated yet | — |

## Not covered by automated tests

- Reload on return to the app (`refetchOnWindowFocus` on events, event details, comments, announcements; grants `'always'`): a TanStack option, no own logic.
- Service worker timeout and app-shell fallback: Workbox config, only testable against a built and installed PWA.
