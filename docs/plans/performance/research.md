# Performance research: app start and network requests

Read-only investigation, 2026-12-19, on `master` @ `a62d553`. No app code or data changed.
Database numbers are from the **Karlsruhe** production project only (read-only `SELECT`/`EXPLAIN` in
`begin read only` transactions). Munich was not checked.

## Summary

**About "1000x":** that is not realistic. The app is small: 2,414 events, 10,399 attendance rows,
130 users, about 420 KB gzip of JS at start-up. Start-up time comes from (a) JS download and parse,
(b) 3–4 network round trips that wait on each other, and (c) one slow kind of query (RLS on the events
view). What is realistic:

- **The events query on the database: about 20x faster** (measured 58 ms warm / 157 ms cold with
  RLS vs 2.5 ms for the same query without RLS).
- **Opening the app again: content right away** when the persisted cache is still there, which it
  often is not today (24 h limit).
- **Cold start: 1–2 fewer round trips** (guess: 0.2–0.6 s on mobile).
- **Start-up JS: about 20–25 % smaller** (about 100 KB gzip less, estimate).

Ranked by payoff per effort:

| # | Recommendation | Expected gain | Effort |
|---|---|---|---|
| 1 | Keep the persisted query cache for 7+ days instead of 24 h (`maxAge` + `gcTime`), ideally in IndexedDB | Cached content on screen at once for anyone who didn't open the app in the last 24 h; no 4-step loading waterfall | XS |
| 2 | Rewrite the hot RLS policies (`events`, `event_attendance_user_mapping`, `group_user_mapping`, `event_group`) so membership is looked up **once per query** (`"group" = any((select private.my_group_ids()))`), not with a security-definer function **per row** | events_user_view 58–157 ms → probably < 10 ms (no-RLS baseline 2.5 ms); also speeds up attendance, comments and the event detail page | M |
| 3 | Break up the start-up waterfall: load grants and `app_config` from `session.user.id` in parallel with the current user, and preload the layout and home chunks while those load | 1–2 fewer round trips on a cold start | S |
| 4 | Service worker: serve the app shell (`index.html`) from the precache, or at least give `NetworkFirst` a `networkTimeoutSeconds` and turn on navigation preload | An installed PWA on a bad connection ("lie-fi") no longer waits for the network before showing anything | S |
| 5 | Notifications: stop loading **all** notifications (median 112 KB, max 280 KB JSON per user) on every start just to count the unread ones; load a page of them and use a `head`/count query for the badge | Up to 280 KB less per start, smaller persisted cache | S |
| 6 | Load only the active language (`translation.de.json` / `.en.json` are both in the start-up bundle) | −36 to −39 KB gzip | S |
| 7 | Fix `loadedOnStartup` in `vite.config.js`: barrel files (`lucide-react`, `date-fns`, `@base-ui`) put library code that only lazy pages use into the start-up `vendor` chunk (168 lucide icons instead of 9) | −~24 KB gzip (measured with an experimental build) | S |
| 8 | Remove the duplicate `supabase.auth.getUser()` calls (2 requests to `/auth/v1/user` per start) | −2 requests per start | XS |
| 9 | Sentry: `tracesSampleRate` 1.0 → about 0.1, and think about loading tracing later | Fewer requests; −~26 KB gzip if tracing is deferred (estimate) | XS–S |
| 10 | Take `rrule` out of the start-up bundle (`queryClient` → `EventRepository` → `recurrence-expander`) | −~13.6 KB gzip | XS |

## Measurements

### Bundle (`yarn build`, default mode, measured with Node's zlib: gzip -9 and brotli q11)

Start-up files referenced by `build/index.html` (entry script + `modulepreload` + stylesheet):

| File | raw | gzip | brotli |
|---|---:|---:|---:|
| `vendor-*.js` | 1042.0 KB | 324.3 KB | 276.7 KB |
| `i18n-*.js` (both languages) | 222.3 KB | 71.5 KB | 56.4 KB |
| `app-*.js` | 63.9 KB | 19.6 KB | 17.4 KB |
| `routes-*.js` | 20.1 KB | 5.5 KB | 4.8 KB |
| `index-*.js` | 4.9 KB | 2.0 KB | 1.8 KB |
| `app-*.css` | 163.9 KB | 25.9 KB | 20.7 KB |
| **Total** | **1517 KB** | **448.7 KB** | **377.7 KB** |

On top of that, the home page loads `MainLayout`, `DialogsProvider` and `HomePage` (24.3 KB gzip
together, plus about 25 small shared chunks). The font is only the Latin subset of Geist
(29 KB woff2; the other subsets have `unicode-range`). The precache holds 192 entries, 3,747 KiB.

Vendor chunk composition (rollup-plugin-visualizer, share of the minified size; the per-module gzip
sums overstate real sizes and are only good for ranking): react-dom, @sentry/* (~19 % together),
@base-ui/react, date-fns (143 modules), @supabase/auth-js, react-router, @tanstack/react-query,
rrule, tailwind-merge, lucide-react (175 modules).

Experiments (in a copy of the repo under `/tmp`, not committed):

| Build | Start-up JS gzip |
|---|---:|
| Current `manualChunks` | 422.8 KB |
| No `manualChunks` (Rollup default, one entry chunk) | 399.4 KB, with 9 lucide icons instead of 168 |
| `rrule` alone (esbuild, minified) | 13.6 KB |
| Sentry as configured (`instrument.tsx` integrations) | 53.3 KB, of which ~26 KB is tracing/logging on top of a minimal init |
| `translation.de.json` / `translation.en.json` | 39.3 / 35.8 KB |

### Database (Karlsruhe, `pg_stat_statements` since 2025-08-12; EXPLAIN runs on 2026-12-19)

- **Upcoming events query** (as a member of 7 groups, `role authenticated`, `request.jwt.claims` set):
  96 rows, **157 ms cold / 58 ms warm** with RLS vs **2.5 ms** for the same query without RLS (as
  `postgres`). With RLS the planner calls `is_user_in_group` / `is_parent_member_of_group` on 2,415
  event rows (331 filtered out per group), `is_member_of_event` / `is_parent_member_of_event` on every
  attendance row in both `count(*)` subqueries, and it can no longer combine the `startingDateTime`
  index with the group index (BitmapAnd).
- `pg_stat_statements` (all-time means, includes older query shapes): `events_user_view` list queries
  mean 52–289 ms; notifications by user mean 169 ms (23,723 calls); `group_user_mapping`
  join requests 16–72 ms; the attendance RPC 88 ms.
- The notifications query took 265 ms on its first run and **0.6 ms** on the next runs. So many of the
  slow means are cold-cache or CPU spikes, not bad plans (guess: small compute size, see open questions).
- `SELECT name FROM pg_timezone_names` (PostgREST schema cache reload): 12,528 calls, mean 392 ms,
  max 6.8 s. That is about 26 reloads a day since Aug 2025. While the schema cache reloads, API
  requests can stall.
- Payload sizes: notifications per user median 112 KB, max 280 KB JSON (no `limit`); the upcoming
  events list for one member is ~114 KB JSON (918 B per event + 293 B embedded group, repeated per row).
- Performance advisor: only 36 "unused index" infos; no `auth_rls_initplan` warnings. The advisor does
  not flag security-definer functions called per row, which is the real cost here.

## Findings

### 1. Start-up critical path

Sequence on a signed-in start (file:line):

1. `index.html:93` module script → `vendor`, `app`, `routes` and `i18n` are modulepreloaded (good).
   The splash is inline CSS (good).
2. `src/index.tsx:9-11` runs `./instrument` (Sentry init with BrowserTracing, Supabase tracing,
   console logging: `src/instrument.tsx:40-67`) and `./translation/i18n`, which **statically imports
   both languages** (`src/translation/i18n.tsx:6-7`).
3. `src/lib/queryClient.tsx:74-93`: persisted cache restored from **localStorage**, `maxAge` 24 h
   (`:77`), then **every query is invalidated** (`:92`), so everything restored is refetched.
   `queryClient.tsx:5` imports `EventRepository` (for offline answer replay), which pulls in `rrule`.
4. `src/App.tsx:34-63` registers the service worker (`immediate: true`); an update check runs on start,
   on focus, on visibility change and every 5 min.
5. `src/features/auth/AuthGate.tsx:31-35` `getSession()` (local; refreshes the token over the network
   when it has expired, and every later request waits for that).
6. `AuthGate.tsx:21` current user = `user` + `group_user_mapping(*, event_group(*))` in parallel
   (`src/tanstack/auth.ts:24-27`). **The app shows `LoadingScreen` until this is done** (`AuthGate.tsx:47-49`),
   unless the cache restored it.
7. `AuthGate.tsx:23` grants start **only after** the current user is there (`useUserGrantsQuery(currentUser?.id)`),
   though `session.user.id` is already known → one extra round trip.
8. `src/AppRoutes.tsx:55` `GrantsProvider` **blocks again** until grants **and** `app_config` are loaded
   (`src/features/auth/GrantsContext.tsx:19-30`); `app_config` only starts here → it waits for step 6.
9. Only then are the lazy chunks `MainLayout`, `DialogsProvider` and `HomePage` requested
   (`src/routes/lazy-components.ts`), and only after they run do the page queries start: events,
   notifications, join requests, payments.

So a cold start has **4 phases that wait on each other**: user → grants+config → chunks → page data.
On a repeat start the persisted cache skips phases 1–2 visually, but only for 24 h.

All pages are lazy (`lazyWithRetry`); only `AppRoutes`, `AuthGate`, layout helpers (`SplitView`,
`ScrollRestorer`), the PWA update UI and the error screen are eager. Still eager but avoidable:
`AppUpdate.tsx:2` imports `SidebarFooter` (pulls `sidebar`, `sheet` and `tooltip` into `app`).

### 2. Request waterfalls, duplicates, over-fetching

- **Duplicate `useUserGrantsQuery`**: it is called in `AuthGate.tsx:23` **and** `GrantsContext.tsx:19`.
  The query is shared, but the effect runs twice: 2× `supabase.auth.getUser()`
  (`useUserGrantsQuery.tsx:30`), each a `GET /auth/v1/user` (supabase-js `GoTrueClient.getUser` →
  `_request(..., '/user')`, `node_modules/@supabase/auth-js/dist/module/GoTrueClient.js`), plus the
  same 4 realtime channels registered twice (`channel()` returns the existing channel,
  `node_modules/@supabase/realtime-js/dist/module/RealtimeClient.js:274-285`, so one unmount removes
  them for both). `rt:gp` and `rt:gf` listen to **all** rows of `group_permissions` and
  `group_features`. The user id is already in the session, so `getUser()` is not needed here.
- **Notifications** are loaded completely (`select('*')`, no limit:
  `src/repository/NotificationsRepository.ts:7-15`) on the home page and for the unread badge, which
  only counts (`src/components/layout/navigation.tsx:54-57`). That is up to 280 KB, kept in
  localStorage too.
- **Events list**: `select('*, group: event_group(*)')` (`src/repository/EventRepository.ts:235-241`)
  embeds the full group in each of the ~96 rows. That is moderate over-fetching; the bigger cost is RLS (section 3).
- **React Query defaults** (`queryClient.tsx:13-17`): `staleTime` 60 s, `gcTime` 24 h,
  `refetchOnWindowFocus: false`, `networkMode: 'offlineFirst'`. These are sensible. `gcTime` must be
  ≥ `maxAge`, or the persisted data is garbage-collected early (TanStack docs).
- **Persistence**: `createAsyncStoragePersister({ storage: window.localStorage })`. localStorage is
  synchronous and has a 5 MB limit. TanStack's docs recommend IndexedDB as "faster, stores more than
  5MB, and doesn't require serialization". On a start more than 24 h after the last one, the cache is
  thrown away and the user sees the full waterfall.
- The router is rebuilt whenever the `user` object changes (`AppRoutes.tsx:20`). Structural sharing
  keeps the reference when the data is unchanged, so this only matters after profile changes.
- No N+1 found on the home page. The `count(*)` subqueries in the view are per row, but indexed (`idx_eaum_event_state`).

### 3. Database

- `events_user_view` is `security_invoker` (`supabase/migrations/20261214080000_required_items.sql:587-627`),
  so RLS of `events`, `event_attendance_user_mapping`, `group_user_mapping`, `event_group` and `items`
  applies to each base row and to each row in its subqueries.
- The policies call **security-definer functions with a per-row argument**, which Postgres cannot
  cache in an initPlan:
  - `events_select`: `is_user_in_group("group") or is_parent_member_of_group("group")`
    (`supabase/migrations/20261203120000_supabase_advisor_fixes.sql:141-142`)
  - `attendance_select`: `is_member_of_event(event) or is_parent_member_of_event(event)` (`:115-116`).
    Each call does a join of `events` + `group_user_mapping`, once per attendance row.
  - `groups_select` and `gum_select` call `authorize(...)` and `is_user_in_group(...)` **without**
    `(select …)` (`:130-137`, `:177-178`). `authorize` is a plain `LANGUAGE sql` function, not marked
    `STABLE` (`supabase/migrations/20251123154825_change_column_type_of_user_and_player.sql`); the plan
    shows it in a per-row filter.
- Supabase's RLS guides recommend exactly this fix: wrap functions in `select` so the result is
  cached per statement, and "fetch the relevant data from the target table into an array or set
  instead, then use an `in` or `any` operation". For example `"group" = any ((select private.my_group_ids()))`,
  where `my_group_ids()` returns the user's (and parent-visible) group ids as an array, once per query.
  The same set can serve the attendance policy through `event in (select id from events where "group" = any(...))`
  or a denormalized `group` column. The pgTAP tests in `supabase/tests/` should pin the current
  visibility rules before such a rewrite.
- Indexes on the hot paths exist (`events.startingDateTime`, `events.group`, `eaum(event,state)`,
  `gum(user)`, `gum(group)`, `notifications(user)`). The duplicate `gum` indexes created in older
  migrations are already gone in production (live: `group_user_mapping_pkey`, `_user_idx1`,
  `idx_gum_group`). A `notifications(user, created_at desc)` index only helps once the query gets a
  `limit`.

### 4. Caching and hosting

- `firebase.json` sets `no-cache` only for `/index.html`, `/service-worker.js` and `/git_commit.txt`.
  Hashed `/assets/**` have **no explicit Cache-Control**, so Firebase's default applies (from memory,
  1 h; the docs site was blocked, **not verified**). An `immutable, max-age=31536000` header for
  `/assets/**` only helps first visits and the SW install, because the SW precache serves repeat loads.
- `src/service-worker.ts:70-84`: navigations use `NetworkFirst` **without `networkTimeoutSeconds`**.
  Workbox only falls back to the cache when the network request fails
  (`workbox-strategies/src/NetworkFirst.ts`: the timeout is only used "if set"). So on a slow or
  hanging connection, every app open waits for `index.html` from the network, although the SW has a
  complete precache. Options: serve the precached `index.html` for navigations
  (`createHandlerBoundToURL`) and rely on the existing update flow (`checkForAppUpdate`), or keep
  NetworkFirst with a 2–3 s timeout and enable navigation preload (`registration.navigationPreload.enable()`,
  MDN), so the request does not wait for the SW to boot.
- `index.html:6-7` `<meta http-equiv="cache-control">` has no effect on HTTP caching (only real headers
  do). It is harmless.
- Compression: Firebase Hosting serves gzip/brotli automatically (from the Firebase docs, not verified
  here because the site was blocked). Brotli would save another 71 KB on the start-up files (377.7 vs 448.7 KB).
- `modulepreload` is emitted for all start-up chunks (good). The font is not preloaded, but its
  `font-family` is also used by the inline splash, so a `<link rel="preload" as="font">` for the
  Latin woff2 would avoid a late font swap (small).

### 5. Other

- Images: Supabase public images are `CacheFirst` (100 entries, 30 days) in the SW (`service-worker.ts:96-112`).
  Avatars are shown at the uploaded size (`getPublicUrl`, `src/repository/UserRepository.ts:61`); uploads
  are compressed client-side (`src/tanstack/user.ts:84`). Supabase image transformations
  (`/render/image/...?width=`) would shrink list avatars but need the Pro plan. Small gain at 130 users.
- Sentry `tracesSampleRate: 1.0` (`instrument.tsx:67`) records a transaction for every page load and
  navigation, plus spans for every Supabase call (`supabaseIntegration(..., { tracing: true })`, `:49-53`),
  plus logs (`enableLogs`, `consoleLoggingIntegration`). This mainly costs CPU and some network, not
  start-up blocking. Sentry's docs show sampling rates below 1.0 for production and offer
  `lazyLoadIntegration()` to keep integrations out of the initial bundle.
- `manualChunks` (`vite.config.js:26-33`, `:151-156`): `loadedOnStartup` follows `importers`. Every
  icon module's importer is the `lucide-react` barrel, and the barrel is imported by start-up code. So
  every icon, every `date-fns` function and every `@base-ui` part used anywhere ends up in `vendor`.
  Measured: `traffic-cone` (only used by `ShopOrderPage` and `itemIcons`) is in the start-up vendor
  chunk; the default Rollup split keeps it out. Fix by deciding "start-up" from the entry chunk's
  actual modules, or by listing the core libraries explicitly and letting Rollup place the rest
  (keeping the update-size goal of the existing comment). Careful: simply leaving node_modules
  unassigned while `app` is a manual chunk pulled them into `app` (122 KB gzip) in my test, because
  Rollup adds a manual chunk's dependencies to it (Rollup docs, `output.onlyExplicitManualChunks`).

## Recommendations

| # | Change | Impact | Effort | Risk |
|---|---|---|---|---|
| 1 | `maxAge` 7–14 d and `gcTime` ≥ `maxAge` (max ~24 d because of the setTimeout limit); IndexedDB persister (`idb-keyval`) | High (repeat opens) | XS–S | Low; stale data is shown briefly but always revalidated (`queryClient.tsx:92`) |
| 2 | RLS rewrite with array/set lookups once per query; wrap `authorize()` in `(select …)` | High (every events/attendance query) | M | Medium: security-relevant, needs pgTAP coverage first |
| 3 | Grants + `app_config` keyed by `session.user.id`, started in parallel; prefetch home queries and preload `MainLayout`/`HomePage` chunks during auth | Medium–high (cold starts) | S | Low |
| 4 | App shell from precache, or `networkTimeoutSeconds` + navigation preload | High on bad networks | S | Low–medium (update flow must still work; e2e covers PWA updates?) |
| 5 | Notifications: `limit` + unread count via `count: 'exact', head: true` | Medium | S | Low |
| 6 | Lazy-load the inactive language (i18next `resources` per language or a backend that imports the JSON) | Medium (−36–39 KB gz) | S | Low; render must wait for the language (Suspense already exists) |
| 7 | Fix `loadedOnStartup` barrel problem | Low–medium (−~24 KB gz) | S | Low; check the "few renamed files per update" goal |
| 8 | Drop `getUser()` in `useUserGrantsQuery`; call the hook once (in `GrantsProvider`) | Low–medium (−2 requests, −duplicate channels) | XS | Low |
| 9 | `tracesSampleRate` ~0.1; consider `lazyLoadIntegration` for tracing | Low–medium | XS–S | Low (less tracing data) |
| 10 | `rrule` via dynamic import in the offline-replay `mutationFn` | Low (−13.6 KB gz) | XS | Low |
| 11 | `Cache-Control: public, max-age=31536000, immutable` for `/assets/**` in all three hosting targets | Low (first visit / updates) | XS | Low |
| 12 | Find out why PostgREST reloads its schema cache ~26×/day (392 ms each) | Unknown | S | Low |

## Open questions

- What compute size do the Supabase projects use? The cold-vs-warm spread (265 ms → 0.6 ms for the
  same notifications query) suggests a small, shared-CPU instance. An upgrade might help more than
  some code changes, but costs money; that is Karl's call.
- How often do players really open the app? If most opens are more than 24 h apart, recommendation 1
  is the biggest single win. Sentry could tell (sessions), but I did not query it.
- What causes the ~12.5k PostgREST schema reloads? Candidates: deploys (migrations on every
  production push), PostgREST restarts, DDL in functions. Not determined.
- Munich was not measured; its data is probably smaller, but the RLS issue is the same schema.
- No real-device timing (Lighthouse/WebPageTest) was possible here: the production hosts are blocked
  in this session. A Sentry `pageload` trace query (LCP, TTFB) would give the real baseline.

## Sources

The official doc sites (tanstack.com, supabase.com/docs, developer.chrome.com, web.dev,
firebase.google.com, docs.sentry.io, rollupjs.org, i18next.com) were **blocked** by this session's
network allowlist, so the doc sources come from their GitHub repos or from library source:

- TanStack Query, persistQueryClient (gcTime ≥ maxAge, 24-day limit, IndexedDB recommendation):
  https://raw.githubusercontent.com/TanStack/query/main/docs/framework/react/plugins/persistQueryClient.md
- TanStack Query, request waterfalls:
  https://raw.githubusercontent.com/TanStack/query/main/docs/framework/react/guides/request-waterfalls.md
- TanStack Query, prefetching:
  https://raw.githubusercontent.com/TanStack/query/main/docs/framework/react/guides/prefetching.md
- Supabase RLS ("Call functions with `select`", initPlan caching):
  https://raw.githubusercontent.com/supabase/supabase/master/apps/docs/content/guides/database/postgres/row-level-security.mdx
- Supabase RLS performance ("Avoid joins in policy expressions", `in`/`any` with a set):
  https://raw.githubusercontent.com/supabase/supabase/master/apps/docs/content/guides/database/postgres/row-level-security-performance.mdx
- Supabase image transformations (Pro plan and above):
  https://raw.githubusercontent.com/supabase/supabase/master/apps/docs/content/guides/storage/serving/image-transformations.mdx
- Workbox `NetworkFirst` (`networkTimeoutSeconds`):
  https://raw.githubusercontent.com/GoogleChrome/workbox/v7/packages/workbox-strategies/src/NetworkFirst.ts
- MDN NavigationPreloadManager:
  https://raw.githubusercontent.com/mdn/content/main/files/en-us/web/api/navigationpreloadmanager/index.md
- Rollup `output.manualChunks` / `onlyExplicitManualChunks`:
  https://raw.githubusercontent.com/rollup/rollup/master/docs/configuration-options/index.md
- Sentry lazy-loading integrations:
  https://raw.githubusercontent.com/getsentry/sentry-docs/master/docs/platforms/javascript/common/configuration/integrations/index.mdx
- Sentry `tracesSampleRate` example:
  https://raw.githubusercontent.com/getsentry/sentry-docs/master/platform-includes/performance/traces-sample-rate/javascript.mdx
- realtime-js `channel()` reuse: `node_modules/@supabase/realtime-js/dist/module/RealtimeClient.js:274-285` (v2.93.2)
- auth-js `getUser()` network call: `node_modules/@supabase/auth-js/dist/module/GoTrueClient.js` (`_request(..., '/user')`)
- Not verified (sites blocked): Firebase Hosting default `Cache-Control` and automatic brotli
  (https://firebase.google.com/docs/hosting/manage-cache), i18next lazy loading
  (https://www.i18next.com/how-to/add-or-load-translations).
