# CLAUDE.md

## 1. Think Before Coding

**Don't assume. Don't hide confusion. Surface tradeoffs.**

Before implementing:

- State your assumptions explicitly. If uncertain, ask.
- If multiple interpretations exist, present them - don't pick silently.
- If a simpler approach exists, say so. Push back when warranted.
- If something is unclear, stop. Name what's confusing. Ask.

## 2. Simplicity First

**Minimum code that solves the problem. Nothing speculative.**

- No features beyond what was asked.
- No abstractions for single-use code.
- No "flexibility" or "configurability" that wasn't requested.
- No error handling for impossible scenarios.
- If you write 200 lines and it could be 50, rewrite it.

Ask yourself: "Would a senior engineer say this is overcomplicated?" If yes,
simplify.

## 3. Surgical Changes

**Touch only what you must. Clean up only your own mess.**

When editing existing code:

- Don't "improve" adjacent code, comments, or formatting.
- Don't refactor things that aren't broken.
- Match existing style, even if you'd do it differently.
- If you notice unrelated dead code, mention it - don't delete it.

When your changes create orphans:

- Remove imports/variables/functions that YOUR changes made unused.
- Don't remove pre-existing dead code unless asked.

The test: Every changed line should trace directly to the user's request.

## 4. Goal-Driven Execution

**Define success criteria. Loop until verified.**

Transform tasks into verifiable goals:

- "Add validation" → "Write tests for invalid inputs, then make them pass"
- "Fix the bug" → "Write a test that reproduces it, then make it pass"
- "Refactor X" → "Ensure tests pass before and after"

For multi-step tasks, state a brief plan:

```
1. [Step] → verify: [check]
2. [Step] → verify: [check]
3. [Step] → verify: [check]
```

Strong success criteria let you loop independently. Weak criteria ("make it
work") require constant clarification.

## 5. UI Work Follows the Design Philosophy

Before creating or changing any screen, dialog or form, read
`docs/DESIGN_PHILOSOPHY.md` and follow it (topic cards, optional settings behind
switches, inline validation, danger zones, de/en translations, 360 px first).

## 6. Project Overview

Roundnet Hub: React 19 + TypeScript + Vite PWA (also a Capacitor store app) on
Supabase (Postgres, Auth, Storage, Edge Functions in Deno), hosted on Firebase.
One codebase, one app per community (tenant): Karlsruhe and Munich, each with its
own Supabase project and `environments/.env.<tenant>` file. See `README.md` for
the full tech stack and folder layout.

- Entry: `src/index.tsx` → `src/App.tsx` → `src/AppRoutes.tsx`.
- Features in `src/features/*`, data access in `src/repository/*`, React Query in
  `src/tanstack/*`, shared UI in `src/components/ui` (shadcn/ui, lucide icons).
- Translations: every user-facing text goes into both
  `src/translation/locales/translation.de.json` and `translation.en.json`.
- DB migrations: `supabase/migrations/`, pgTAP tests: `supabase/tests/`, edge
  functions: `supabase/functions/`.
- Shared Claude Code skills are committed in `.claude/skills/` (the rest of
  `.claude/` is git-ignored, so personal settings stay local).

## 7. Build, Run and Test

```bash
yarn install --frozen-lockfile   # Node 24, Yarn 1
yarn start                       # dev server on http://localhost:5173
yarn build                       # production build (CI builds with this)
yarn typecheck                   # tsc --noEmit (CI runs it; Vite itself does not type-check)
yarn test --run                  # unit tests (Vitest, src/tests/*.test.ts(x))
npx vitest run src/tests/<file>  # a single unit test file
yarn format                      # Prettier
yarn test:db                     # pgTAP DB tests (needs `supabase start`)
yarn test:functions              # Deno edge function tests (needs `supabase start`)
yarn gen-types:local             # regenerate Supabase types after a migration
yarn db:reset:dev                # local reset + demo data with every feature (supabase/seeds/dev_seed.sql, login admin@seed.local / password123)
```

### Playwright e2e tests

Specs live in `e2e/playwright/*.spec.ts`. Every spec imports `test`, `expect`
and `flow` from `./fixtures` (not from `@playwright/test`) and uses the helpers in `helpers.ts`
(`adminClient`, `ensureUser`, `grantGroup`, `grantUser`, `signIn`). Each test
creates its own users and data through the service-role client against the
**local** Supabase stack only.

Projects in `playwright.config.ts`:

- `chromium` (1180 px tablet): all tests except `@wide`.
- `wide` (1440 px): only tests tagged `@wide` (list and detail side by side).
- `mobile` (iPhone 13 viewport): only tests tagged `@mobile`.

Every test links to a user-facing function with
`{ annotation: flow('<area>.<function>') }`. A new function gets a new entry in
`e2e/coverage-manifest.json`; CI turns this into the README test-status table
(never edit that table by hand).

Run locally (needs Docker):

```bash
cp e2e/supabase.config.toml supabase/config.toml   # if missing
supabase start
docker exec -i supabase_db_roundnet_karlsruhe_app psql -U postgres -q < e2e/storage-policies.sql
# Export API_URL / ANON_KEY / SERVICE_ROLE_KEY from `supabase status -o env` as
# VITE_SUPABASE_URL, SUPABASE_URL, VITE_SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY
# (see the "Export local stack env" step in .github/workflows/playwright.yml)
npx playwright install chromium                     # once
npx playwright test e2e/playwright/<file>.spec.ts   # starts `yarn start` itself
```

If Docker or `supabase start` is not available (e.g. cloud agent sessions), run
the suite in CI instead: Actions → "Playwright tests" → Run workflow on your
branch (`gh workflow run playwright.yml --ref <branch>`).

**Important:** Playwright does NOT run on PR checks. PR checks only run the
type check, unit tests, build, DB tests and Deno tests. Playwright runs after a merge into
`production`, and a failure there blocks the deploy for everyone. So before
asking for a merge, dispatch the Playwright workflow on your branch and link the
green run in the PR.

## 8. Tests Are Part of Every Change

- Every change checks which tests it affects (unit, DB, Deno **and Playwright**)
  and updates or adds them **in the same PR**. A PR that changes behaviour
  without touching tests needs a sentence in the description saying why.
- A new user-facing feature gets at least one Playwright test (plus a
  `coverage-manifest.json` entry); a bug fix gets a test that would have caught
  it.
- For every UI change, search `e2e/playwright/` for the texts, labels, roles and
  routes you touch (`grep -rn "<old text>" e2e/`) and check for collisions:
  - renamed labels or button texts that specs still look for,
  - moved elements (other page, tab, dialog, card, menu),
  - new text that duplicates an existing one on the same page, so
    `getByText`/`getByRole` suddenly matches twice (strict-mode error).

Known e2e pitfalls:

- In a `mode: 'serial'` spec, only tag self-contained tests with `@mobile`; the
  `mobile` project skips untagged tests, so a `@mobile` test that depends on an
  earlier untagged one fails.
- Picker dialogs open over pages that may show the same text: scope with
  `page.getByRole('dialog')`.
- Short texts like scores (`5:0`) match times like `15:00`: use `exact: true`.
- supabase-js bulk `insert`/`upsert` with rows that have different keys sends
  missing keys as `null` (not the column default): give every row the same keys.
- TanStack `mutate(vars, { onSuccess })` callbacks are dropped if the component
  unmounts first: use `mutateAsync().then(...)` for toasts in such places.
- Texts that depend on today's date or time need a fixed date in the test data.

## 9. Branches, PRs and Releases

- Branch from `master` and open PRs into `master`. Only Karl merges.
- `production` is only updated by release PRs `master` → `production`, merged
  with a **merge commit** (never squash or rebase), so both branches stay in
  sync. A hotfix merged into `production` must be merged back into `master`
  before the next release PR (check `git log origin/master..origin/production`).
- Every push to `production` runs Playwright + DB tests, pushes migrations to
  both tenants, deploys edge functions and both apps. The app version is
  computed by CI (patch +1 per release); only change major/minor in
  `package.json` by hand.
- Errors are tracked in Sentry, not GitHub issues.

## 10. Database and Data Rules

- **Never INSERT, UPDATE or DELETE data in the Supabase databases (staging,
  Karlsruhe, Munich) without Karl's explicit permission for that exact write.**
  Ask first. Reading is fine. Schema changes only go through migrations in a PR.
- Migrations don't need to stay backward-compatible with older app versions;
  rare errors in stale clients are accepted. No compat shims or CI checks for
  this.
- User fields `role` and `verified` are no longer used: don't build UI or logic
  on them.
- Feature shortcuts in the web manifest may only point to pages no player can be
  locked out of (no feature- or permission-gated routes).
- Push notifications: an automatic push is fine when it carries news people
  need (e.g. a training moved to another hall). Keep the volume low so nobody
  turns notifications off: only the people affected, one push per action, no
  duplicate from another trigger, and a topic they can mute in the profile.

## 11. Plans, Mockups and Screenshots for Review

Anything Karl should review goes into the repo, in the PR:

```
docs/plans/<feature>/
  plan.md          # goal, decisions, open questions, steps
  mockup.html      # optional, self-contained (inline CSS, no external assets)
  *.png            # screenshots of the mockup or the built screens (360 px wide first)
```

- **Plan first, code later (bigger features):** open a **draft PR** that only
  contains `docs/plans/<feature>/`. Karl comments on the PR; once he agrees,
  build the feature on the same branch and mark the PR ready for review.
- **Small changes:** skip the plan; put before/after screenshots into
  `docs/plans/<feature>/` (or drag them into the PR description).
- Show screenshots inline in `plan.md` / the PR description with relative links
  (`![event page](docs/plans/<feature>/event.png)`), so they render on GitHub.
- Delete the folder once the feature has shipped (merged into `master`); the
  merged PR and git history keep it. Mockups in the project files folder go too.
