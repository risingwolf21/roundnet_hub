# Code quality research: clean code, refactoring, architecture

Read-only review, 2026-12-19, on `a38b23b`. No app code or data changed. Numbers come from
`wc`/`grep`/`find`, `npx tsc --noEmit`, `npx eslint src` and `npx knip` (no config, so its hits were
checked by hand before they went in here). Line numbers are for this commit.

## Summary

- **The architecture is sound and mostly followed.** `repository` → `tanstack` → `features` holds for
  the large majority of the code: 173 of 189 `useQuery`/`useMutation` calls live in `src/tanstack`,
  16 repositories use the same object style, and there are 17 query key factories with only 8 literal keys outside them.
  This is not a codebase that needs a rewrite.
- **The biggest gap is that nothing type-checks the app in CI.** `vite build` only transpiles, and
  no workflow runs `tsc` or ESLint. `tsc --noEmit` reports **20 errors in app code today** (plus 178
  from Deno files that the root `tsconfig.json` should not include). Some are real bugs, such as a
  prop that is passed but never declared, and two copies of `@tanstack/query-core`.
- **Errors reach Sentry twice.** The global `MutationCache`/`QueryCache` handlers already call
  `captureException` (`src/lib/queryClient.tsx:30-59`), and `src/tanstack/*` calls it again **45 times**
  in its own `onError` handlers.
- **About 20 UI files call Supabase directly**, although `docs/DESIGN_PHILOSOPHY.md:85` says "UI code
  never calls Supabase directly". Most are auth screens (acceptable), but a few are plain data access
  in dialogs.
- **Dead and forked code is small but real:** 4 unused Supabase template forms (382 lines), 2 stale
  copies of group mutations that diverged from `src/tanstack/groups.ts`, 1 hand-written table type
  plus an `as any` for a table that is now in the generated types, and a stale copy of the generated
  types for edge functions (463 differing lines).
- **React usage is good.** There are only 40 `useEffect` calls in 381 files (14 of them in the vendored
  `components/ui/map.tsx`). The few effects that copy props into state, or fetch outside React Query,
  are listed below.
- **A few god components** (`CreateOrUpdateEventDialog.tsx` 943 lines, `EventInformation/index.tsx`
  774, `ConstellationsBoard.tsx` 751) carry most of the complexity. Split them only when a feature
  touches them anyway.
- **Test coverage fits the risk well:** 74 unit test files, 97 pgTAP files (9,200 lines; RLS lives in
  the DB, so this is where most of the risk is), 40 Playwright specs with 171 `flow()` annotations,
  and 4 Deno test files.

## 1. Architecture and layering

Intended layering (README.md:680-709, DESIGN_PHILOSOPHY.md:85): `src/repository/*` talks to Supabase,
`src/tanstack/*` wraps it in React Query hooks, and `src/features/*` and `src/components/*` render.

**What holds:**

- All 16 repositories have the same shape (`export const XRepository = { async … }`, one object per
  file). That is easy to read and easy to mock in tests.
- 173 of 189 query/mutation hooks are in `src/tanstack/*` (grep `use(Infinite)?Query[<(]|useMutation[<(]`).
- Only 6 feature files call a repository directly (`grep -E "[A-Za-z]+Repository\.[a-z]+\("`).
- Features depend on each other sparingly, and most of these imports go to `auth` (grants) or
  `events`. There are two small cycles between feature folders: `events ↔ trials` and
  `auth ↔ games`. They are harmless today; keep an eye on them.

**Where it is bypassed (files that import `@/lib/supabase` outside `repository/`, tests excluded):**

| Kind | Files | Verdict |
|---|---|---|
| Auth flows (`supabase.auth.*`) | `features/auth/{AuthGate,LoginForm,SignUpForm,ForgotPassword,ResetPassword,signOut}`, `features/profile/tabs/ChangePasswordTab.tsx`, `tanstack/auth.ts` | Acceptable. Auth calls are session plumbing, and wrapping them adds nothing |
| Unused templates | `components/supabase/{login,sign-up,forgot-password,update-password}-form.tsx` (0 importers, 382 lines) | Delete |
| Data access in UI | `components/dialogs/SearchAndSelectUsersDialog.tsx:45-55` (inline `useQuery` + `supabase.from('user')`), `features/drinks/dialog/EditDrinkDialog.tsx:55-63` (storage upload), `features/admin/UserPlayerMapping.tsx:59` (RPC), `features/profile/tabs/NotificationsTab.tsx:57-78`, `features/push/WebPushKeeper.tsx:41` | Move into a repository function. Each move is small |
| Edge function call by hand-built URL | `features/admin/dialogs/EditUserDialog.tsx:38-43` reads the session token and `fetch`es `https://${PROJECT_ID}.functions.supabase.co/reset-user-password` | Use `supabase.functions.invoke` like `PlayerDataRepository.ts:61` and `bundesliga/repository.ts:135` do |
| Parallel query folder | `features/groups/query/*.ts` (5 files; 3 import supabase directly) | 2 are dead forks (see §4). Move the other 3 into `tanstack/groups.ts` |
| Feature-owned stack | `features/bundesliga/{repository.ts,useBundesliga.ts}`, `features/auth/tanstack/useUserGrantsQuery.tsx` | Coherent on their own, but they are a third and fourth place where queries live. Fine to leave; note it in README |
| Lib | `tanstack/appConfig.ts:10`, `lib/useLiveInvalidate.ts` (realtime channel) | Acceptable |

**Reverse dependencies:** lower layers import from component files:

- `src/tanstack/events.ts:7` imports `TransformationTrigger` from `features/events/dialogs/TransformEventDialog`.
- `src/tanstack/admin.ts:1` and `src/repository/AdminUsersRepository.ts:1` import `UserEdited` from
  `features/admin/dialogs/EditUserDialog`.
- `src/repository/GamesRepository.ts:1` imports a type from `features/games/startLevels`.

These are type-only today, so the bundle is not affected. But they turn the dependency direction
around: a repository should not have to know about a dialog. Move these types to
`features/<x>/types.ts` (as `features/events/types.ts` already does for `DeleteEventType`), or next
to the repository.

## 2. Largest files and god components

Top `.ts/.tsx` by lines (excluding `components/ui`, generated types, tests):

| Lines | File | Note |
|---:|---|---|
| 943 | `src/features/events/dialogs/CreateOrUpdateEventDialog.tsx` | Main component is lines 115-783 (~670 lines). Also holds `SelectRecurrenceEndDialog` and an exported but unused `PledgesDialog` (knip) |
| 836 | `src/tanstack/events.ts` | 15 mutations. Long but well structured, with shared helpers for snapshot/restore/optimistic updates (lines 47-97). Fine |
| 774 | `src/features/events/EventInformation/index.tsx` | 45 imports, 25 hook calls. Main component lines 307-626 |
| 751 | `src/features/events/dialogs/ConstellationsBoard.tsx` | Calls `GamesRepository` directly 5x (lines 168, 169, 672, 711, 712) |
| 728 | `src/features/groups/PublicGroupInformation.tsx` | 35 imports, 25 hook calls |
| 635 | `src/features/games/ReportScore.tsx` | 15 `useState` (the most in the app) |
| 589 | `src/repository/EventRepository.ts` | 5 of the 15 `as unknown as` casts in `src/` |
| 552 | `src/features/shop/dialogs/ShopItemDialog.tsx` | Deepest nesting (34 spaces) |
| 518 | `src/features/homepage/HomePage.tsx` | |
| 481 | `src/AppRoutes.tsx` | Route table. Long by nature, fine |
| 479 | `src/features/bundesliga/BundesligaPlannerPage.tsx` | 3 `exhaustive-deps` disables (lines 118, 126, 143) |
| 466 | `supabase/functions/push-worker/index.ts` | 7 `any` |
| 462 | `src/features/bundesliga/BundesligaTeamPage.tsx` | |
| 423 | `src/features/events/dialogs/TransformEventDialog.tsx` | |
| 412 | `src/features/challenges/dialogs/CreateOrUpdateChallengeDialog.tsx` | |

App code (`src`, without generated types): 381 files, ~48 k lines. The median file is small. The
complexity sits in about 6 event/game screens.

**Recommendation:** don't split by line count. Split when a change touches the file and the part has
a clear name, for example the recurrence section of `CreateOrUpdateEventDialog`, or the attendance
chips (`AnswerChip`, `EventInformationAttendanceState`, `CoachAttendanceState`) that already sit at
the top of `EventInformation/index.tsx:108-306` and can move to their own file unchanged.

## 3. React patterns

Judged against react.dev [You Might Not Need an Effect](https://react.dev/learn/you-might-not-need-an-effect)
("When something can be calculated from the existing props or state, don't put it in state";
to reset state, pass a `key`; fetching in effects needs cleanup and "modern frameworks provide more
efficient built-in data fetching mechanisms").

**Good:**

- 40 `useEffect` in total (14 in the vendored `components/ui/map.tsx`). Most of the rest are real
  synchronisation with outside systems (`useIsOffline`, `useCloseOnBack`, `useSwipeToClose`,
  `useLiveInvalidate`).
- Server state lives in React Query, not in `useState`. There are only 5 contexts (grants,
  application, dialogs, feature toggles, PWA update), each with one clear job.
  `DialogsProvider` replaces prop drilling for dialogs.
- React 19 `use(Context)` is used (`ApplicationContext.tsx`, `FeatureToggleContext.tsx`).
- ESLint has `react-hooks` 7 and `@eslint-react` recommended rules. `eslint src` gives **0 errors,
  72 warnings**: 30 `no-explicit-any`, 13 unused vars, 10 array-index keys, 6 `exhaustive-deps`,
  6 `set-state-in-effect`, 5 `use-state` naming, 2 lazy-init.

**Worth fixing:**

- **Fetching in an effect next to a query for the same data:**
  `features/events/dialogs/ConstellationsCreationDialog.tsx:32-52` calls
  `GamesRepository.fetchGamesForEvent` inside `loadRoster()` from a `useEffect` (exhaustive-deps
  disabled), while `useEventMatches(payload.event.id)` on line 31 already loads the same rows through
  React Query (`tanstack/events.ts:188-192`). This means two requests, no cache and no race
  guard. A `useQuery` for the roster that builds on `games.data` removes the effect.
- **Copying props into state with an effect:** `features/grants/GrantsEditorDialog.tsx:156-165`
  (two `set-state-in-effect` disables plus an `initializedForId` ref). React's answer is to pass
  `key={payload.id}` to the editor and initialise state from the loaded data, or to keep only the
  *diff* against `currentPerms` in state.
  `features/bundesliga/BundesligaPlannerPage.tsx:171-176` sets `activeOpp` from `opponents` in an
  effect; it can be derived: `const active = opponents.some(o => o.id === activeOpp) ? activeOpp : opponents[0]?.id`.
- **Silenced dependency lists** (5 disables): `BundesligaPlannerPage.tsx:118,126,143`,
  `AuditLogScreen.tsx:95`, `ConstellationsCreationDialog.tsx:51`. The `absentIds.join(',')` trick
  (line 127) hides an unstable array. Using `useMemo` on `absentIds` itself is cleaner.
- `ReportScore.tsx` has 15 `useState` for one form. A `useReducer` or one state object would make the
  allowed transitions explicit. Only do this if the screen changes again.

## 4. Duplication and dead code

Verified by hand (knip's no-config run also flags entry points such as the service worker, edge
functions and scripts; those were dropped):

| What | Evidence | Lines |
|---|---|---:|
| Supabase template forms, never imported | `src/components/supabase/*.tsx` (4 files) | 382 |
| Stale fork of `useJoinGroup` | `features/groups/query/joinGroupMutation.ts` (0 importers). The live one in `tanstack/groups.ts:57` has since got the `23505` handling and the `joinRequested` cancel | 70 |
| Stale accept-request mutation | `features/groups/query/acceptRequestMutation.ts` (0 importers) | 75 |
| Unused files | `features/drinks/Drinklist.page.tsx`, `hooks/useUserLocation.tsx`, `lib/date-fns.tsx`, `features/keys/types.ts`, `tests/renderWithProviders.tsx`, `theme/munich_roundnet_theme.tsx` + `theme/roundnet_karlsruhe_theme.tsx` (0 importers each; please confirm the themes are not loaded by path elsewhere, e.g. Capacitor) | ~680 |
| Unused exported hooks | `tanstack/events.ts`: `useCreateNextOccurences`, `useEventTransformation`, `useEventTransformationApplication`, `useDeleteEventTransformation`, `useUpsertEventTransformation`. Also `useAllDrinksAsAdmin`, `useVouchers`, `useArchivedChallenges`, `useItemHistory`, `useGroupUsers`, `useSharedGroupMembers`, `useUsers` (admin), `useDirectUserGrants` | — |
| Same constant twice | `EVENT_DATE_FIELDS` in `tanstack/events.ts:85` and `features/events/dialogs/CreateOrUpdateEventDialog.tsx:65` | 1 |
| Unused deps | `@babel/core`, `baseline-browser-mapping`. Also `eslint`, `typescript`, `shadcn`, `workbox-build` are in `dependencies`, not `devDependencies` (`package.json:9-58`) | — |
| Leftover `role`/`verified` (CLAUDE.md §10 says unused) | `EditUserDialog.tsx:32-34,86-98` (state never set), `tanstack/admin.ts:145-146`, `AdminUsersRepository.ts:42` still writes `verified` | — |

**Repeated mutation boilerplate:** 47 `onMutate`, 59 `cancelQueries` and 131 `setQueryData` calls
across `src/tanstack`. `events.ts` already has a small set of helpers (`snapshotEventLists`,
`restoreEventLists`, `updateEventEverywhere`) that keep this readable. Other files (`drinks.ts`,
`tournamentCosts.ts`, `groups.ts`) repeat the cancel/snapshot/rollback steps by hand. A generic
"optimistic update" helper is **not** recommended (it would hide the per-cache logic). Copying the
events approach into a file when it is next touched is enough.

## 5. TanStack Query usage

Against [Query Options](https://tanstack.com/query/latest/docs/framework/react/guides/query-options)
("one of the best ways to share queryKey and queryFn between multiple places") and the
[MutationCache reference](https://tanstack.com/query/v4/docs/reference/MutationCache) ("the global
callbacks will **always** be called").

**Good:**

- 17 key factories (`eventKeys`, `groupKeys`, …) with an `all` root, and hierarchical keys, so prefix
  invalidation works (`tanstack/events.ts:20-37`).
- Only 8 literal keys outside the factories (`SearchAndSelectUsersDialog.tsx:45`, `tanstack/admin.ts:52`,
  `appConfig.ts:7`, `user.ts:14,22,35`, plus 2 literal invalidations `games.ts:50` → `['player_data']`
  and `queryClient.tsx:74` → `['events']`, which match `playerDataKeys.all`/`eventKeys.all`).
- `queryOptions` is used where one query is shared between a hook and a prefetch
  (`eventsQueryOptions`, `tanstack/events.ts:100`).
- Error toasts and offline behaviour are set once, in a central place (`lib/queryClient.tsx:14-59`).
  `mutationMeta` is typed through `Register` (`src/types/tanstack.d.ts:4`).
- 108 `invalidateQueries` calls, nearly all through factories.

**Worth fixing:**

- **Double Sentry reports:** the global `MutationCache.onError` (`queryClient.tsx:31-50`) and
  `QueryCache.onError` (`:53-58`) always call `captureException`. `src/tanstack/*` has 45 more
  `captureException` calls, mostly in mutation `onError` (e.g. `drinks.ts:59,102,146,202,257`,
  `tournamentCosts.ts:43,66,88`, `events.ts:300-825` ×10). Each failed mutation of those therefore
  creates two Sentry events, the second with less context. Drop the local calls, or move their extra
  tags into `mutation.meta` and read them in the global handler.
- **Two copies of `@tanstack/query-core`** (5.99.0 at the root via `react-query-persist-client` /
  `query-async-storage-persister`, 5.108.7 nested under `react-query`). This causes the 2 type errors
  in `lib/queryClient.tsx:89,115` and can split the cache classes. Pin all `@tanstack/*` packages to
  the same version (`package.json:15-17`).
- `useEvents(filter, limit)` ignores `limit` (`tanstack/events.ts:109`, tsc TS6133).
- Global `QueryCache.onError` toasts every failed query, but DESIGN_PHILOSOPHY.md:102 asks for
  `ListError` with a retry button "instead of an error toast". Today a list that fails can show both.
  Consider `meta: { suppressErrorToast }` for queries too, or no toast for queries that have data on
  screen.

## 6. TypeScript strictness

`tsconfig.json`: `strict`, `noImplicitAny`, `strictNullChecks`, `noUnusedLocals`,
`noUnusedParameters`, `noImplicitReturns` are on. Off: `noUncheckedIndexedAccess`,
`noFallthroughCasesInSwitch`, `exactOptionalPropertyTypes`, `verbatimModuleSyntax`.
`useUnknownInCatchVariables` is on through `strict`.

| Metric | Count |
|---|---:|
| `tsc --noEmit` errors in app/e2e/config | **20** |
| `tsc --noEmit` errors in `supabase/functions` (Deno globals, `npm:` specifiers) | 178 |
| `any` (`: any`, `as any`, `any[]`, `<any>`) in `src` + functions, excl. tests | 37 |
| `as unknown as` in `src`, excl. tests | 15 (5 in `EventRepository.ts`) |
| Other `as Type` casts in `src`, excl. tests/ui | 131 |
| `@ts-ignore` / `@ts-expect-error` / `@ts-nocheck` | 0 |
| `eslint-disable` lines | 30 (10 `use-state` naming, 9 nested components, 5 exhaustive-deps, 3 set-state-in-effect) |

**The key finding:** [Vite](https://vite.dev/guide/features) "only performs transpilation on `.ts`
files and does NOT perform type checking", and suggests running `tsc --noEmit` in addition to the
build. No workflow does this (`.github/workflows/master.yml:55-61` runs `yarn test --run` and
`yarn run build` only), and no workflow runs ESLint. The 20 errors include:

- `features/profile/User.tsx:146` passes `user` to `CalendarTab`, whose props don't declare it.
- `ui/command.tsx:58`, `games/dialogs/ReportSetsDialog.tsx:46`, `keys/dialogs/KeyHandOverDialog.tsx:24`
  pass `showCloseButton`/`variant` that `DialogContentProps` doesn't have (the props are dropped silently).
- `ui/calendar.tsx:95`, `profile/tabs/CalendarTab.tsx:95` use a `table` class name that
  react-day-picker 10 no longer has (the styles are probably not applied).
- `lib/queryClient.tsx:89,115`: the duplicate query-core (§5).
- `tests/eventMutations.test.tsx:87`: test data no longer matches the insert type.
- 11 unused variables (e.g. `EditUserDialog.tsx:86,88`, `ReportScore.tsx:117`).

The 178 Deno errors come from the root `tsconfig.json` `include` having `supabase/functions/**/*`.
These files are type-checked by Deno, not by `tsc`. Drop them from `include` so that `tsc` is clean
and usable.

Other notes:

- `TournamentCostRepository.ts:3-18` defines its own row type and `(supabase as any).from('tournament_costs')`,
  although `tournament_costs` is now in `supabase-generated.types.ts:3232`. Switch to `Tables<'tournament_costs'>`.
- `AdminUsersRepository.ts:133-143` uses `any` for the dynamic analytics RPC and table names. A
  union of the allowed names would type it.
- There are three places for DB types: `src/types/supabase-generated.types.ts` (19 importers),
  `src/types/supabaseTypes.ts` (63 importers, hand-written joins), and `types/supabase/index.ts`
  (8 importers, outside `src`). Merging the last into `src/types/supabaseTypes.ts` removes one import
  path (`@types/*` alias in `tsconfig.json`).
- [`noUncheckedIndexedAccess`](https://www.typescriptlang.org/tsconfig/noUncheckedIndexedAccess.html)
  would catch `opponents[0].id`-style access, but it would produce a lot of churn. **Not worth it now.**

## 7. Error handling

- **Central and good:** `lib/userError.ts` maps backend errors to translated messages and prefers
  `hint` codes over message matching. 21 files use it. The global caches toast and report in one
  place.
- **Mixed repository style:** 188 `.throwOnError()` versus 23 `if (error) throw` /
  `if (result.error)` in `src/repository`. Some code does both: `GroupsRepository.addUserToGroup` uses
  `throwOnError()` (line 22), and the hooks then check `result.error` again
  (`tanstack/groups.ts:67`). Others swallow errors:
  `GroupsRepository.fetchSingleGroupWithUsers` (line 28) ignores the error of the
  `event_groups_view` query and returns `null`, so the page shows "not found" when the real problem
  is a network or RLS error. Pick `throwOnError()` everywhere.
- `userError.ts:25-33` still matches error **message substrings**, some of them German
  (`Benutzer muss selbst i[nm] Match vorkommen`). Raising these in SQL with a `hint` (as the shop and
  trial errors already do) makes them independent of the message text. Do this per error, when its
  SQL function changes anyway.
- 12 `console.*` calls outside tests. That is fine.

## 8. Naming consistency

- Repositories, keys and hooks are consistent (`XRepository`, `xKeys`, `useX` / `useXMutation`).
- File names mix styles: 150 PascalCase, 49 camelCase, 5 kebab (`hooks/use-mobile.tsx`, shadcn
  default), and `tanstack/player_data.ts` and `tanstack/trialKeys.ts` next to `tanstack/trials.ts`.
  Mostly harmless. **Not worth a rename sweep** (it would touch every import and break `git blame`).
- `.tsx` files without JSX (`lib/queryClient.tsx`, `utils/index.tsx`, `hooks/useDeviceId.tsx`,
  `features/auth/tanstack/useUserGrantsQuery.tsx`). Cosmetic.
- Typos in public names: `eventTranformation` (`tanstack/events.ts:35-36`), `useCreateNextOccurences`.

## 9. Tests

| Layer | Files | Lines | Fits the risk? |
|---|---:|---:|---|
| pgTAP (`supabase/tests`) | 97 | 9,200 | Yes. Permissions are RLS and security-definer functions (129 migration files use `security definer`), so most of the risk is here |
| Playwright (`e2e/playwright`) | 40 | 5,127 | Yes. 171 `flow()` annotations against `coverage-manifest.json` (20 areas) is unusually disciplined |
| Vitest (`src/tests`) | 74 | 5,960 | Good on mutations (optimistic updates, offline answers), repository fixes and pure helpers (lineup, constellations, recurrence) |
| Deno (`supabase/functions/tests`) | 4 | — | Thin: authz, lang, two parsers. `push-worker` (466 lines, the most `any`) has no unit test |

The gaps are small: `push-worker` sending/cleanup logic, and a CI type-check (§6) that would have
caught the `eventMutations.test.tsx` type drift.

## 10. Edge functions

Against Supabase [Development tips](https://supabase.com/docs/guides/functions/development-tips)
(shared code in an `_`-prefixed folder, e.g. `_shared/supabaseAdmin.ts`, `_shared/cors.ts`).

- **Good:** `_shared/` exists with `sentry.ts` (a `withSentry` wrapper), `worker.ts` (worker-secret
  check) and `lang.ts`. Every function uses `withSentry`, and the workers use `isWorkerCall`.
- **Repeated boilerplate:** all 10 functions repeat `createClient(SUPABASE_URL, SERVICE_ROLE_KEY, …)`
  plus `Sentry.init({...})`. CORS headers are copied in `fetch-bundesliga/index.ts:52-56` and
  `fetch-player-info/index.ts:67-71`. A `_shared/supabaseAdmin.ts` and `_shared/cors.ts` (the layout
  in the Supabase docs) remove that.
- **Stale shared types:** `_shared/supabase-generated.types.ts` differs from
  `src/types/supabase-generated.types.ts` by 463 lines (missing `needs_trainer`, `shop_item_fields`,
  …). Only `gen-types:local` copies it (`package.json:73`); `gen-types:production`/`:staging` don't.
  Supabase documents a CI job that regenerates the types and fails on `git diff`
  ([Generate types using GitHub Actions](https://supabase.com/docs/guides/deployment/ci/generating-types)).
  A cheaper option is to make all three scripts copy the file.
- **Version drift:** `@sentry/deno` is pinned in `fetch-bundesliga/deno.json` only.
  `cheerio` is loaded from `esm.sh` at an RC version (`1.0.0-rc.12`). The top-level `import_map.json`
  and the 9 per-function `deno.json` files list the same packages.

## 11. SQL migrations (brief)

- 170 migrations, all `YYYYMMDDHHMMSS_name.sql` except `000_initial.sql` and one double extension
  (`20260318140003_user_matches.sql.sql`). `supabase db lint --fail-on error` runs in CI
  (`master.yml:24`).
- 595 `set search_path` occurrences go with the `security definer` functions. That is good hygiene.
- Functions are redefined many times (`games.add_match_with_sets` 22×, `games.apply_elo_for_match`
  14×, 299 distinct `create or replace function` names). Finding the current body means looking for
  the newest migration. A declarative schema would solve this, but that is a large switch across
  two tenants. **Not worth it now.** Running `supabase db dump --schema` locally when needed is enough.

## Prioritized refactoring list

Effort: S < ½ day, M ≈ 1–2 days, L > 2 days. Ordered by payoff per effort and risk.

| # | Problem | Evidence | Suggested change | Effort | Risk | Payoff |
|---|---|---|---|---|---|---|
| 1 | Nothing type-checks or lints in CI | §6. 20 `tsc` errors today, 0 workflows run `tsc`/`eslint` | Remove `supabase/functions/**/*` from root `tsconfig.json` `include`, fix the 20 errors, add `npx tsc --noEmit` (and optionally `eslint --max-warnings=<current>`) to `master.yml` | S–M | Low | **High**: catches silent prop/type drift on every PR |
| 2 | Two copies of `@tanstack/query-core` | `node_modules/@tanstack/{query-core 5.99.0, react-query/node_modules/…/5.108.7}`, `queryClient.tsx:89,115` | Pin `react-query`, `react-query-persist-client`, `query-async-storage-persister` to the same version | S | Low | Medium: one cache implementation, 2 type errors gone |
| 3 | Errors reported to Sentry twice | 45 `captureException` in `src/tanstack` + global handlers `queryClient.tsx:30-59` | Delete local `captureException` in `onError`. Pass tags through `meta` if needed | S | Low | Medium: cleaner Sentry, less noise |
| 4 | Dead / forked code | §4: `components/supabase/*` (382 lines), `groups/query/{join,accept}*.ts`, 7 unused files, ~13 unused hooks | Delete after a grep. Move the 3 live `groups/query` mutations into `tanstack/groups.ts` | S | Low | Medium: fewer wrong places to edit |
| 5 | UI calls Supabase directly | §1 table (5 data-access files + `EditUserDialog` hand-built URL) | Move each into its repository. Use `supabase.functions.invoke('reset-user-password')` | S each | Low | Medium: enforces DESIGN_PHILOSOPHY.md:85, easier mocking |
| 6 | Stale edge-function types | `_shared/supabase-generated.types.ts` 463 lines behind | Copy in all `gen-types:*` scripts, or add the Supabase "types up to date" CI check | S | Low | Medium: edge functions see real columns |
| 7 | Hand-typed table + `as any` | `TournamentCostRepository.ts:3-18`, `AdminUsersRepository.ts:133-143` | Use `Tables<'tournament_costs'>`, type RPC/table names as unions | S | Low | Low–Medium |
| 8 | Fetch-in-effect and prop→state effects | `ConstellationsCreationDialog.tsx:32-52` (duplicates `useEventMatches`), `GrantsEditorDialog.tsx:156-165`, `BundesligaPlannerPage.tsx:171-176` | Roster as `useQuery`, `key={payload.id}` reset, derive `activeOpp` | S–M | Medium (constellations has tests: `constellationsCreationDialog.test.tsx`) | Medium: one less request, no stale-state bugs |
| 9 | Mixed repository error style, swallowed error | 188 `throwOnError` vs 23 manual checks. `GroupsRepository.ts:28` drops an error | `throwOnError()` everywhere. Remove the now-dead `if (result.error)` in hooks | S–M | Low–Medium | Medium: "not found" stops hiding real errors |
| 10 | Reverse imports repository/tanstack → dialogs | `tanstack/events.ts:7`, `tanstack/admin.ts:1`, `AdminUsersRepository.ts:1`, `GamesRepository.ts:1` | Move `UserEdited`, `TransformationTrigger`, `StartLevel` into `features/<x>/types.ts`. Drop `role`/`verified` from `UserEdited` while there | S | Low | Low–Medium: clean dependency direction |
| 11 | Edge function boilerplate | 10× `createClient` + `Sentry.init`, 2× CORS | `_shared/supabaseAdmin.ts`, `_shared/cors.ts` | S | Low (Deno tests + Playwright) | Low |
| 12 | God components | §2. `CreateOrUpdateEventDialog` 943, `EventInformation` 774, `ConstellationsBoard` 751 | Extract named parts **only when a feature touches them** (attendance chips, recurrence section) | M each | Medium (many e2e specs touch these screens) | Medium over time |

**Not worth doing (now):** a feature-folder restructure or moving everything into
`features/*/api`; a generic optimistic-update abstraction; renaming files to one case style;
enabling `noUncheckedIndexedAccess`; squashing migrations or switching to declarative schemas;
removing every `as` cast (131). Each costs more churn than it saves at this size.

## Sources

- React: [You Might Not Need an Effect](https://react.dev/learn/you-might-not-need-an-effect)
- TanStack Query: [Query Options guide](https://tanstack.com/query/latest/docs/framework/react/guides/query-options),
  [MutationCache reference (global callbacks always called)](https://tanstack.com/query/v4/docs/reference/MutationCache)
- Vite: [Features: TypeScript, transpile only](https://vite.dev/guide/features)
- TypeScript: [noUncheckedIndexedAccess](https://www.typescriptlang.org/tsconfig/noUncheckedIndexedAccess.html),
  [TSConfig reference](https://www.typescriptlang.org/tsconfig/)
- Supabase: [Edge Functions development tips (`_shared`)](https://supabase.com/docs/guides/functions/development-tips),
  [Generate types using GitHub Actions](https://supabase.com/docs/guides/deployment/ci/generating-types)
