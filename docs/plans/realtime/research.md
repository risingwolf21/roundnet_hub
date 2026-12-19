# Supabase Realtime for Roundnet Hub: research

Question from Karl: How can I add realtime data from Supabase? Is it a benefit for my users? What would it cost?

Researched 2026-12-19. Production numbers were read read-only from both projects; nothing was written.

## TL;DR

- **How:** Realtime is already in the code (event comments, user grants), but it **mostly does not work in production**: neither tenant's `supabase_realtime` publication contains `event_comments`, `group_permissions` or `group_features`, and Karlsruhe publishes no tables at all. No migration manages the publication. Step 1 is a migration that publishes the tables (or deleting the dead subscriptions). For new live screens, keep the current pattern: a Postgres Changes subscription that calls `invalidateQueries`. Supabase recommends Broadcast for scale and security ([docs](https://supabase.com/docs/guides/realtime/subscribing-to-database-changes)), but Broadcast needs triggers plus RLS on `realtime.messages`, which isn't worth it at our size.
- **Benefit:** **Small.** Karlsruhe had about 950 attend/decline answers across 83 events in the last 30 days, about 10 per event spread over days. People rarely see a change happen while they are looking at the screen. Push notifications already cover the news (new comment, event changed or cancelled, waiting-list spot, new match). The cases that could really benefit are screens several people watch at once during a training (constellations, match entry) and comment threads during an event day. Refetching when the app comes back to the foreground would cost nothing on Supabase and would cover most "stale data" complaints.
- **Cost:** **$0 per month.** Both projects are in one organization on the **Free plan**. Its quota, shared by the whole organization, is 200 peak connections and 2 million messages per month. My estimate is up to about 100 peak connections and up to about 200,000 messages per month in the worst case. There is no overage billing on Free: going over brings a grace period and then restrictions, so the real risk is restrictions, not a bill.

## What the app already does

| Where | Channel | What it listens to | Reaction |
|---|---|---|---|
| `src/tanstack/events.ts` `useComments` (around line 189), mounted in `EventInformation` | `comments-${eventId}` | `postgres_changes`, all events, `public.event_comments`, filter `event=eq.<id>` | `invalidateQueries(eventComments)` |
| `src/features/auth/tanstack/useUserGrantsQuery.tsx` (mounted app-wide in `AuthGate` **and** `GrantsContext`) | `rt:udg:<uid>` | `user_direct_grants`, filter `user=eq.<uid>` | `invalidateQueries(currentUserGrants)`, debounced 150 ms |
| same | `rt:gum:<uid>` | `group_user_mapping`, filter `user=eq.<uid>` | same |
| same | `rt:gp` | `group_permissions`, unfiltered | same |
| same | `rt:gf` | `group_features`, unfiltered | same |

What production actually publishes (read-only `pg_publication_tables`, 2026-12-19):

| Tenant | Tables in `supabase_realtime` |
|---|---|
| Karlsruhe (`gfvaurdkieqkehsuwotr`) | **none** |
| Munich (`uxmhiczxchtriikyetao`) | `group_user_mapping`, `user_direct_grants` |

Both projects also have `supabase_realtime_messages_publication` on `realtime.messages`, which is Supabase's own publication for Broadcast from the database. `realtime.send` and `broadcast_changes` appear nowhere in the repo.

What this means:

- If a table isn't published, "the server refuses the subscription with `Unable to subscribe to changes with given parameters`" ([docs](https://supabase.com/docs/guides/realtime/postgres-changes)). So in Karlsruhe none of the five channels delivers anything. In Munich only `rt:udg` and `rt:gum` can. Live comments don't work in either tenant. *Inferred from the docs and the publication contents; I didn't open a live socket to confirm.*
- `.subscribe()` is called without a status callback, so these errors never reach the user or Sentry.
- The Munich tables were added by hand in the dashboard. `grep` finds no `alter publication` in `supabase/migrations/`, and the local or e2e stack doesn't publish them either. The tenants have drifted apart.
- Every logged-in client already opens a Realtime socket, because the grants hook runs app-wide. Peak connections are therefore already being used today, and new live screens would mainly add messages.
- Minor: `useUserGrantsQuery` is mounted twice, so the same topics are created twice. How supabase-js handles a duplicate topic was not checked (*unverified*).

Current freshness strategy (`src/lib/queryClient.tsx`): `staleTime: 60_000`, `refetchOnWindowFocus: false`, `gcTime` 24 h, `networkMode: 'offlineFirst'`, and a cache persisted to storage. Some queries override this: grants 5 min, games and app config 1 h, current user `Infinity`, trials `0`. So after a user opens the app, data refreshes only when they navigate or a mutation invalidates it. Coming back to the app refreshes nothing; only the PWA update check runs (`App.tsx`).

## Options

### 1. Postgres Changes (what the code uses today)
- Client listens to INSERT, UPDATE and DELETE on a published table, optionally with a filter. You enable it with `alter publication supabase_realtime add table …` ([docs](https://supabase.com/docs/guides/realtime/postgres-changes)).
- Authorization: the table's own RLS is checked for every subscriber on every change: "Postgres Changes authorizes every event against each subscriber". Changes "are processed on a single thread to preserve their order" ([docs](https://supabase.com/docs/guides/realtime/postgres-changes)).
- DELETE: "Realtime doesn't apply RLS policies to `DELETE` events". On RLS tables `old` holds only the primary key, and DELETE filters need `replica identity full` ([docs](https://supabase.com/docs/guides/realtime/postgres-changes)).
- Scale: Supabase says to switch to Broadcast "if you expect more than ~3,000 concurrent subscribers on the same changes" ([docs](https://supabase.com/docs/guides/realtime/postgres-changes)). We have about 30 daily users per tenant, so this doesn't apply to us.
- Supabase calls it "simpler… requires less setup, but does not scale as well as Broadcast" ([docs](https://supabase.com/docs/guides/realtime/subscribing-to-database-changes)).

### 2. Broadcast from the database
- A trigger calls `realtime.broadcast_changes(...)` or `realtime.send(payload, event, topic, private)`. Clients subscribe to a topic such as `event:<id>` ([docs](https://supabase.com/docs/guides/realtime/broadcast)).
- "By default, all database broadcasts are private." Clients need RLS policies on `realtime.messages`, which can use `realtime.topic()` and the `extension` column, and must call `supabase.realtime.setAuth()` before subscribing ([broadcast](https://supabase.com/docs/guides/realtime/broadcast), [authorization](https://supabase.com/docs/guides/realtime/authorization)).
- Policies "are cached for the duration of the connection". Revoked access keeps flowing until the JWT expires or a new one is sent ([docs](https://supabase.com/docs/guides/realtime/authorization)).
- To force private channels you disable "Allow public access" in Realtime settings ([docs](https://supabase.com/docs/guides/realtime/authorization)). Whether this breaks our existing public `postgres_changes` channels is *unverified*. Test on staging first.
- Supabase calls it "the recommended method for scalability and security" ([docs](https://supabase.com/docs/guides/realtime/subscribing-to-database-changes)). It's worth it at thousands of users. For us it means a trigger per table, a topic naming scheme, `realtime.messages` policies that duplicate the table RLS, and pgTAP tests for all of it.

### 3. Presence
- Shared "who is here" state, "best suited for slow-changing state such as online/offline status… current page". It "is not designed for high-frequency updates" ([docs](https://supabase.com/docs/guides/realtime/presence)).
- A possible use is "3 people are looking at this constellation". It's nice to have, not a need.

### Pairing with TanStack Query
- **Invalidate, don't patch.** On any event, call `invalidateQueries(key)`, as the code already does. Patching with `setQueryData` would have to rebuild our joined views (`events_user_view`, the comment reply tree, matches with players) from a single row, and DELETE payloads hold only the primary key under RLS (see above). Invalidating keeps one code path and lets RLS apply on the refetch ([TanStack docs](https://tanstack.com/query/latest/docs/framework/react/guides/query-invalidation)).
- Debounce bursts, as the grants hook does with 150 ms. An admin bulk-editing 20 answers should cause one refetch, not 20.

### Reconnects, backgrounding, tokens
- Browsers throttle timers in background tabs. Heartbeats then arrive late and the socket drops silently. Supabase recommends `realtime: { worker: true }` plus a `heartbeatCallback` that calls `client.connect()` on `'disconnected'` ([KB](https://supabase.com/docs/guides/troubleshooting/realtime-handling-silent-disconnections-in-backgrounded-applications-592794)).
- Defaults in realtime-js: heartbeat every 25 s, reconnect after 1, 2, 5, then 10 s ([source](https://github.com/supabase/realtime-js/blob/master/src/RealtimeClient.ts), now in [supabase-js/packages/core/realtime-js](https://github.com/supabase/supabase-js/tree/master/packages/core/realtime-js)).
- Tokens: supabase-js forwards `TOKEN_REFRESHED`, `SIGNED_IN` and `INITIAL_SESSION` to `realtime.setAuth(token)`, which pushes the new token to joined channels ([SupabaseClient.ts](https://github.com/supabase/supabase-js/blob/master/packages/core/supabase-js/src/SupabaseClient.ts), [RealtimeClient.ts](https://github.com/supabase/realtime-js/blob/master/src/RealtimeClient.ts)). We use the default auth client, so we don't need to call `setAuth` ourselves. The Broadcast docs still call it once before subscribing to private channels.
- iOS and Android suspend a backgrounded app, so the socket dies. I found no Supabase doc saying missed changes are replayed after a reconnect (*unverified, assume they're lost*). So on every reconnect or `visibilitychange → visible`, invalidate the queries of the open screen. That refetch is useful even without Realtime.
- Capacitor: I found no Capacitor config in this repo, so I couldn't check how the store app wraps the PWA (*unverified*).

## Recommendation for Roundnet Hub

Ranked by benefit for users relative to effort.

| # | What | Benefit | Effort | Verdict |
|---|---|---|---|---|
| 0 | **Refetch when the app comes back to the foreground** (TanStack `focusManager`/`refetchOnWindowFocus` for event list and detail, comments, announcements). No Supabase Realtime needed. | Medium: covers "I opened the app and it showed old answers" | XS | **Do first.** Zero quota |
| 1 | **Fix what's already there:** a migration that adds `event_comments`, `user_direct_grants`, `group_user_mapping`, `group_permissions`, `group_features` to `supabase_realtime` in both tenants and locally, plus a subscribe status callback that reports errors to Sentry. Or delete the dead code. | Small: grants show up without reload; live comments | S | **Decide:** make it work or remove it |
| 2 | **Constellations and match entry during a training**, if several people watch the same screen on court | Possibly real: the only place where many people look at the same data within minutes | S–M (subscribe to the relevant `games` tables, filtered by event) | **Ask Karl how it's used** |
| 3 | **Event detail: attendance list and waiting list** (`event_attendance_user_mapping`, filtered `event=eq.<id>`) | Small: about 10 answers per event spread over days. Waiting-list promotion already sends a push | S | Only together with #1 if cheap |
| 4 | Comments live (comes with #1) | Small: a push already exists for "New comment", and 69 comments/month in Karlsruhe, 9 in Munich | – | Comes for free with #1 |
| – | Announcement reactions | None: `announcement_reactions` has 0 rows in Karlsruhe | – | Skip |
| – | Shop, items, drinks, coaching, costs, Bundesliga | None: rare changes, single editor | – | Skip |
| – | Broadcast or Presence | None at this scale | M | Skip until there are about 1,000 concurrent users |

Implementation sketch for #1 and #3 (Postgres Changes, current pattern):
1. Migration: `alter publication supabase_realtime add table public.event_comments, …;` → verify: a pgTAP test asserts the tables are in `pg_publication_tables`.
2. One small helper `useLiveInvalidate(table, filter, queryKey)` that subscribes with a status callback (errors go to Sentry), debounces, and invalidates. Use it in `useComments`, the grants hook and the event detail → verify: unit test with the existing `supabaseMock`.
3. Set `realtime: { worker: true, heartbeatCallback }` in `src/lib/supabase.tsx` and invalidate on `visibilitychange` → verify: a Playwright test with two browser contexts, where user B answers and user A's attendance list updates without reload.

## Cost

| Item | Free plan (current) | Pro plan | Source |
|---|---|---|---|
| Price | $0 | from $25/month per org | [pricing](https://supabase.com/pricing) |
| Peak concurrent connections included | 200 | 500, then $10 per 1,000 | [usage: peak connections](https://supabase.com/docs/guides/platform/manage-your-usage/realtime-peak-connections) |
| Messages included per month | 2 million | 5 million, then $2.50 per million | [usage: messages](https://supabase.com/docs/guides/platform/manage-your-usage/realtime-messages) |
| Over quota | notification → grace period → restrictions (can include pausing, read-only, 402s); no overage bill | billed | [billing FAQ](https://supabase.com/docs/guides/platform/billing-faq) |
| Quota scope | whole organization, so Karlsruhe and Munich share it | same | [billing](https://supabase.com/docs/guides/platform/billing-on-supabase), [peak connections](https://supabase.com/docs/guides/platform/manage-your-usage/realtime-peak-connections) ("totals from all projects are summed") |
| Hard rate limits per project | 200 connections, 100 msg/s, 100 joins/s, 100 channels per connection, 256 KB broadcast | 10,000 connections, 2,500 msg/s, 3,000 KB | [limits](https://supabase.com/docs/guides/realtime/limits) |

How messages are counted: "Each database change counts as one message per client that listens to the event". A Broadcast counts once for the send plus once per recipient ([docs](https://supabase.com/docs/guides/platform/manage-your-usage/realtime-messages)). A connection counts once it has joined a channel ([docs](https://supabase.com/docs/guides/platform/manage-your-usage/realtime-peak-connections)). Whether heartbeats count isn't stated (*unverified, assumed not*).

Plan: organization "Roundnet Communities" is on **`free`** (Supabase MCP `get_organization`, read-only).

Measured activity (read-only SQL, last 30 days):

| | Karlsruhe | Munich |
|---|---|---|
| Users with an auth session active in 30 days / 1 day | 69 / 25 | 34 / 8 |
| Attend/decline rows updated (`lastUpdate`) | 813 across 83 events | 135 across 40 events |
| Event comments | 69 | 9 |

Assumptions and arithmetic:
- **Peak connections.** One socket per open app or tab, whatever the number of channels. Realistic peak: about 33 daily users across both tenants, so 20–40. Planning for "a few hundred members" with a third online at once gives about 100. Either way that's ≤ 50% of the 200 limit.
- **Messages, realistic** (filtered per event, about 5 people on the same event page when a change happens): (950 answers + 80 comments + a few grant changes) × 5 ≈ **5,000 per month**.
- **Messages, worst case** (every online client hears every change, e.g. unfiltered `rt:gp`/`rt:gf`-style channels, 200 clients): 1,030 × 200 ≈ **206,000 per month**, about 10% of 2 million.
- **Conclusion: $0 per month.** Upgrading to Pro only for Realtime makes no sense. The thing to watch is the organization-wide 200 peak connections, because exceeding it can restrict both tenants. Usage is visible in the dashboard Usage page (not read here).

Non-monetary costs:
- **Phone battery and data:** one websocket with a heartbeat every 25 s while the app is in the foreground ([source](https://github.com/supabase/realtime-js/blob/master/src/RealtimeClient.ts)), plus one refetch per change. That's negligible next to images. The socket already exists today because of the grants hook.
- **Database load:** with Postgres Changes, each change runs one RLS check per subscriber on a single thread ([docs](https://supabase.com/docs/guides/realtime/postgres-changes)). At about 1,000 changes a month that's negligible. Each invalidation also triggers a normal refetch query per open client.
- **Maintenance:** publication migrations per table, two tenants kept in sync, tests with two browser contexts.

## Risks and gotchas

- The publication isn't under migration control, so tenants drift (already happened). Put it in a migration.
- Subscriptions fail silently without a status callback (already the case).
- DELETE events bypass RLS, and under RLS `old` holds only the primary key ([docs](https://supabase.com/docs/guides/realtime/postgres-changes)). Don't render from payloads; invalidate.
- Missed events while backgrounded are not replayed (*unverified*). Always refetch on resume.
- The Free quota is organization-wide, and exceeding it restricts both tenants after the grace period ([billing FAQ](https://supabase.com/docs/guides/platform/billing-faq)).
- Making channels private means turning off "Allow public access" for the project ([docs](https://supabase.com/docs/guides/realtime/authorization)). That could affect existing public channels (*unverified*).
- Playwright: live-update tests need two contexts and must wait for the channel to be `SUBSCRIBED` before writing, or they get flaky.
- CLAUDE.md §10 applies: avoid a second notification path. A live in-app update must not also pop a toast for something a push already announces.

## Open questions for Karl

1. Do several people look at **constellations or match entry at the same time** during a training? If yes, that's the screen worth making live. If no, Realtime has little to offer users.
2. For the existing dead subscriptions: **fix them** (publish the tables in a migration) **or remove them**?
3. Is "refetch when coming back to the app" (option 0) enough for what you had in mind?
4. Any plan to move to Pro for other reasons? Realtime alone doesn't need it.

## Sources

- Supabase: [Postgres Changes](https://supabase.com/docs/guides/realtime/postgres-changes), [Subscribing to database changes](https://supabase.com/docs/guides/realtime/subscribing-to-database-changes), [Broadcast](https://supabase.com/docs/guides/realtime/broadcast), [Authorization](https://supabase.com/docs/guides/realtime/authorization), [Presence](https://supabase.com/docs/guides/realtime/presence), [Limits](https://supabase.com/docs/guides/realtime/limits), [Silent disconnections KB](https://supabase.com/docs/guides/troubleshooting/realtime-handling-silent-disconnections-in-backgrounded-applications-592794)
- Billing: [Pricing](https://supabase.com/pricing), [Realtime messages usage](https://supabase.com/docs/guides/platform/manage-your-usage/realtime-messages), [Peak connections usage](https://supabase.com/docs/guides/platform/manage-your-usage/realtime-peak-connections), [Billing on Supabase](https://supabase.com/docs/guides/platform/billing-on-supabase), [Billing FAQ](https://supabase.com/docs/guides/platform/billing-faq)
- Source code: [realtime-js RealtimeClient.ts](https://github.com/supabase/realtime-js/blob/master/src/RealtimeClient.ts) (archived; moved to [supabase-js/packages/core/realtime-js](https://github.com/supabase/supabase-js/tree/master/packages/core/realtime-js)), [supabase-js SupabaseClient.ts](https://github.com/supabase/supabase-js/blob/master/packages/core/supabase-js/src/SupabaseClient.ts)
- TanStack Query: [Query invalidation](https://tanstack.com/query/latest/docs/framework/react/guides/query-invalidation)
- Project data: Supabase MCP, read-only (`list_projects`, `get_organization`, `execute_sql` SELECTs on `pg_publication_tables`, `auth.sessions`, `event_attendance_user_mapping`, `event_comments`, `announcement_reactions`, `realtime.subscription`), 2026-12-19.
