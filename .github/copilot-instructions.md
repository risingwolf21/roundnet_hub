# Copilot instructions — roundnet_karlsruhe_app

Purpose: Give Copilot sessions the essential commands, architecture overview, and repo-specific conventions needed to make accurate changes or suggestions.

The full and binding rules (tests in every PR incl. Playwright, branch flow, database rules, plans for review) are in `CLAUDE.md` at the repo root. Read and follow it.

---

## Build, test, and lint (commands)
- Install: `yarn install --frozen-lockfile` (Node 24, Yarn 1)
- Dev server: `yarn start`  (alias: `yarn start:staging`)
- Start for tenant (local prod-mode): `yarn start:rk:prod` (Karlsruhe), `yarn start:mrc:prod` (Munich)
- Build: `yarn build` / per-tenant: `yarn build:karlsruhe` / `yarn build:munich`
- Preview build: `yarn preview`

- Unit tests (Vitest):
  - Run all: `yarn test` or `npx vitest`
  - Run single test file: `npx vitest run src/tests/profileCreation.test.tsx`
  - Run tests matching name: `npx vitest -t "namePattern"`
  - Integration tests (`groupCreation`, `profileCreation`) only run when `environments/.env.local` points to a local stack (`supabase start`).

- Database tests (pgTAP): `yarn test:db` (`supabase test db`). Security guards and policy matrices live in `supabase/tests/085`–`089`.
- Edge function tests (Deno): `yarn test:functions` (unit + integration against the local edge runtime).
- Coverage matrix: `e2e/coverage-manifest.json` (rendered into the README test-status table by CI).
- Manual test personas (local only): `yarn seed:personas` / `yarn seed:personas --remove`.

- E2E tests (Playwright, `e2e/playwright/*.spec.ts`, against a local Supabase stack):
  - Run a single spec: `npx playwright test e2e/playwright/<file>.spec.ts` (starts `yarn start` itself; local stack setup in `CLAUDE.md`).
  - Without Docker: dispatch the "Playwright tests" workflow on the branch (`gh workflow run playwright.yml --ref <branch>`). PR checks do not run Playwright.

- Linting: ESLint is configured via `eslint.config.js` but no npm script. Run manually:
  - `npx eslint "src/**/*.{ts,tsx}" --ext .ts,.tsx --config eslint.config.js`

- Formatting: `yarn format` (Prettier)

- Supabase type generation (must run after schema changes):
  - `yarn gen-types:local` / `yarn gen-types:staging` / `yarn gen-types:production` / `yarn gen-types:custom`

---

## High-level architecture (short)
- Frontend: React 19 + TypeScript + Vite. Entry: `src/index.tsx` → `src/App.tsx` → `src/AppRoutes.tsx`.
- Feature-first layout: `src/features/*` contains domain features (events, games, drinks, admin).
- Data access layer: `src/repository/*` contains Repositories that wrap Supabase queries/mutations.
- Client state/fetching: TanStack (React Query) code lives under `src/tanstack/` (queries, persistence). Repositories are used by features/queries.
- Types: Supabase-generated types are in `src/types/supabase-generated.types.ts` (regenerate after migrations).
- Multi-tenant: one app per tenant (Karlsruhe vs Munich), selected by Vite mode and `environments/.env.<tenant>`.
- Backend: Supabase (Postgres + Edge Functions in `supabase/functions/` using Deno). CI/hosting via GitHub Actions + Firebase Hosting.
- PWA: service worker + workbox plugin present (`src/service-worker.ts`, `vite` PWA plugin).

---

## Key conventions & patterns
- Repository pattern: files named `*Repository.ts` under `src/repository/` encapsulate direct DB/HTTP calls. Avoid duplicating low-level Supabase logic elsewhere.
- TanStack organization: domain-specific queries live in `src/tanstack/*` and are the source-of-truth for cache keys and hooks consumed in features.
- Generated types: keep `src/types/supabase-generated.types.ts` in sync. Use `yarn gen-types:*` when schema changes.
- Shared UI: shadcn/ui components live in `src/components/ui` (lucide icons). Reuse them before writing new ones.
- Feature modules: self-contained under `src/features/<feature>/` with pages, dialogs, and subcomponents. Prefer adding UI only inside that folder for that feature.
- Env & modes: Vite modes are used to select tenants (`--mode karlsruhe`, `--mode munich`, `--mode staging`). Use `environments/*.env*` files to mirror production/staging credentials (do not commit `.local` files).
- Tests:
  - Unit tests in `src/tests/` use Testing Library + Vitest.
  - E2E tests in `e2e/playwright/` use Playwright; specs import `test`, `expect` and `flow` from `./fixtures` and use `helpers.ts`. Every change updates the affected e2e tests in the same PR (see `CLAUDE.md`).
- UI design: before building or changing any screen, dialog or form, read and follow `docs/DESIGN_PHILOSOPHY.md` (reference implementations are listed at its end).
- CI/Deployment: GitHub Actions build both tenants and deploy to Firebase. Source maps uploaded to Sentry on deploy.

---

## Files/places of interest for automated assistants
- App entry & routes: `src/index.tsx`, `src/App.tsx`, `src/AppRoutes.tsx`
- Data/repository layer: `src/repository/*`
- TanStack queries & hooks: `src/tanstack/*`, `src/hooks/*`
- Supabase edge functions: `supabase/functions/`
- Env templates: `environments/` (contains `.env.*` files used in scripts)
- Tests: `src/tests/` (unit), `e2e/playwright/` (e2e), `supabase/tests/` (pgTAP), `supabase/functions/tests/` (Deno)
- Typegen script: `scripts/generate-types.ts` and package.json `gen-types:*` scripts

---

Keep this file focused and update it when adding new automation (e.g., adding `lint` npm script, switching test runner, or adding a new MCP server).
