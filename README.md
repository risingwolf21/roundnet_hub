<br/>
<p align="center">
  <a>
    <img src="src/images/Karlsruher_Kojoten_Logo.svg" alt="Roundnet Karlsruhe" height="120">
    &nbsp;&nbsp;
    <img src="src/images/Roundnet_Munich_Logo.png" alt="Munich Roundnet Community" height="120">
  </a>

  <h2 align="center">Roundnet Hub</h2>

  <p align="center">
    The app for Roundnet communities: trainings, groups, games, challenges and more. One codebase, one app per community.
    <br/>
    <br/>
    <br/>
    <p align="center">
      <a href="https://roundnet-karlsruhe.web.app">🌐 Karlsruhe Production</a>
      ·
      <a href="https://munich-roundnet.web.app">🌐 Munich Production</a>
      ·
      <a href="https://staging-roundnet-karlsruhe.web.app">🧪 Staging</a>
      ·
      <a href="https://github.com/risingwolf21/roundnet_hub/issues">🐛 Report Bug</a>
    </p>
  </p>
</p>

[![Production](https://github.com/risingwolf21/roundnet_hub/actions/workflows/production.yml/badge.svg?branch=production)](https://github.com/risingwolf21/roundnet_hub/actions/workflows/production.yml) [![Master](https://github.com/risingwolf21/roundnet_hub/actions/workflows/master.yml/badge.svg?branch=master)](https://github.com/risingwolf21/roundnet_hub/actions/workflows/master.yml) [![Backup](https://github.com/risingwolf21/roundnet_hub/actions/workflows/backup.yml/badge.svg)](https://github.com/risingwolf21/roundnet_hub/actions/workflows/backup.yml)

## 📋 Table of Contents

- [Teststatus](#-teststatus)
- [Overview](#-overview)
- [Communities](#-communities)
- [Tech Stack](#-tech-stack)
- [Getting Started](#-getting-started)
- [Environment Configuration](#-environment-configuration)
- [Available Scripts](#-available-scripts)
- [Development Workflow](#-development-workflow)
- [Deployment](#-deployment)
- [Database Management](#-database-management)
- [Project Structure](#-project-structure)
- [Contributing](#-contributing)

## 🧪 Teststatus

Ende-zu-Ende-Tests (Playwright, Chromium Desktop + iPhone-Viewport) gegen einen lokalen Supabase-Stack. Die Tabelle wird bei jedem Lauf von `playwright.yml` neu berechnet (`scripts/e2e-report.mjs`, Funktionsliste in `e2e/coverage-manifest.json`).

<!-- E2E-STATUS:START -->
<!-- Automatisch erzeugt von scripts/e2e-report.mjs (CI: playwright.yml) — nicht von Hand bearbeiten. -->

Stand: 2026-11-03 13:13 UTC · Commit `1047171`

**Funktionsabdeckung: 95.8 %** (97 voll + 9 teilweise von 106 Funktionen) · **E2E-Tests:** 104/105 Desktop, 11/11 Mobil bestanden

| Bereich | Funktionen | ✅ voll | 🟡 teilweise | ❌ fehlgeschlagen | 🐞 bekannter Fehler | ⬜ offen | Abdeckung |
|---|---:|---:|---:|---:|---:|---:|---:|
| Anmeldung & Konto | 7 | 4 | 3 | 0 | 0 | 0 | 78.6 % |
| Events / Training | 15 | 14 | 1 | 0 | 0 | 0 | 96.7 % |
| Teilnahme & Warteliste | 9 | 9 | 0 | 0 | 0 | 0 | 100 % |
| Probetraining | 5 | 5 | 0 | 0 | 0 | 0 | 100 % |
| Mitbringliste & Zusagen (Pledges) | 5 | 5 | 0 | 0 | 0 | 0 | 100 % |
| Kommentare | 4 | 4 | 0 | 0 | 0 | 0 | 100 % |
| Gruppen | 10 | 10 | 0 | 0 | 0 | 0 | 100 % |
| Rechte & Features | 4 | 4 | 0 | 0 | 0 | 0 | 100 % |
| Getränke | 7 | 7 | 0 | 0 | 0 | 0 | 100 % |
| Turnierkosten | 3 | 3 | 0 | 0 | 0 | 0 | 100 % |
| Schlüssel & Material | 3 | 3 | 0 | 0 | 0 | 0 | 100 % |
| Spiele & Rangliste | 6 | 6 | 0 | 0 | 0 | 0 | 100 % |
| Challenges | 4 | 4 | 0 | 0 | 0 | 0 | 100 % |
| Bundesliga-Planer | 4 | 3 | 1 | 0 | 0 | 0 | 87.5 % |
| Profil & Einstellungen | 7 | 5 | 2 | 0 | 0 | 0 | 85.7 % |
| Benachrichtigungen | 4 | 3 | 1 | 0 | 0 | 0 | 87.5 % |
| Administration | 4 | 3 | 1 | 0 | 0 | 0 | 87.5 % |
| Allgemein | 5 | 5 | 0 | 0 | 0 | 0 | 100 % |
| **Gesamt** | **106** | **97** | **9** | **0** | **0** | **0** | **95.8 %** |

Abdeckung = (voll + ½ · teilweise) / Funktionen. „Teilweise“: die App wird bis zur Grenze nach außen getestet (z. B. Push-Abo gespeichert, Mail-Anfrage gesendet), der externe Dienst selbst ist blockiert.

<details><summary>Alle Funktionen im Detail</summary>

**Anmeldung & Konto**

- ✅ Login mit E-Mail/Passwort <sub>`auth.login`</sub>
- ✅ Falsches Passwort zeigt Fehler <sub>`auth.login.wrong`</sub>
- 🟡 Registrierung <sub>`auth.signup`</sub>
- 🟡 Passwort vergessen anfordern <sub>`auth.forgot`</sub>
- 🟡 Passwort zurücksetzen (Link aus Mail) <sub>`auth.reset`</sub>
- ✅ Logout <sub>`auth.logout`</sub>
- ✅ Geschützte Seite leitet ohne Login zum Login <sub>`auth.redirect`</sub>

**Events / Training**

- ✅ Eventliste zeigt nur Events der eigenen Gruppen <sub>`events.list`</sub>
- ✅ Einzelnes Event anlegen <sub>`events.create`</sub>
- ✅ Wiederkehrendes Event (Serie) anlegen <sub>`events.create.recurring`</sub>
- ✅ Einzelnes Event bearbeiten <sub>`events.edit.single`</sub>
- ✅ Serie bearbeiten (dieses & zukünftige) <sub>`events.edit.series`</sub>
- ✅ Event absagen <sub>`events.cancel`</sub>
- ✅ Event löschen <sub>`events.delete`</sub>
- ✅ Serie ab einem Termin beenden (dieses & folgende löschen) <sub>`events.delete.series`</sub>
- ✅ Pflichtfelder im Event-Formular werden geprüft <sub>`events.validation`</sub>
- ✅ Übersicht wiederkehrende Events <sub>`events.recurring.list`</sub>
- ✅ Nächste Termine generieren <sub>`events.recurring.generate`</sub>
- ✅ Eventdetails (Zeit, Ort, Beschreibung) <sub>`events.details`</sub>
- 🟡 Ort auf der Karte wählen <sub>`events.place`</sub>
- ✅ Konstellationen / Teams erstellen <sub>`events.constellations`</sub>
- ✅ Spiele-Tab eines Events <sub>`events.matches`</sub>

**Teilnahme & Warteliste**

- ✅ Zusagen <sub>`attendance.attend`</sub>
- ✅ Absagen <sub>`attendance.decline`</sub>
- ✅ Als Trainer zusagen <sub>`attendance.trainer`</sub>
- ✅ Ohne event.signup keine Buttons <sub>`attendance.noperm`</sub>
- ✅ Nach Antwortfrist: Anfrage statt Zusage <sub>`attendance.deadline`</sub>
- ✅ Warteliste bei vollem Event <sub>`attendance.waitlist`</sub>
- ✅ Nachrücken von der Warteliste <sub>`attendance.promote`</sub>
- ✅ Teilnehmerliste ansehen <sub>`attendance.list`</sub>
- ✅ Trainer/Admin setzt Teilnahme anderer <sub>`attendance.admin`</sub>

**Probetraining**

- ✅ Beitrittsanfrage als Probenutzer annehmen <sub>`trials.accept`</sub>
- ✅ Probenutzer landet im Probe-Pool <sub>`trials.attend`</sub>
- ✅ Limit für Probe-Teilnehmer <sub>`trials.limit`</sub>
- ✅ Probenutzer zum Mitglied machen <sub>`trials.promote`</sub>
- ✅ Probemitgliedschaft läuft ab <sub>`trials.expire`</sub>

**Mitbringliste & Zusagen (Pledges)**

- ✅ Mitbring-Item zum Event hinzufügen <sub>`items.add`</sub>
- ✅ Item zusagen (Pledge) <sub>`items.pledge`</sub>
- ✅ Zusage zurückziehen <sub>`items.unpledge`</sub>
- ✅ Benötigten Gegenstand (Schlüssel/Halle) festlegen <sub>`items.required`</sub>
- ✅ Item entfernen <sub>`items.remove`</sub>

**Kommentare**

- ✅ Kommentar schreiben <sub>`comments.create`</sub>
- ✅ Auf Kommentar antworten <sub>`comments.reply`</sub>
- ✅ Ohne event.comment keine Kommentare <sub>`comments.noperm`</sub>
- ✅ Vergangenes Event: keine Kommentare mehr <sub>`comments.past`</sub>

**Gruppen**

- ✅ Öffentliche Gruppenliste <sub>`groups.list`</sub>
- ✅ Gruppe direkt beitreten <sub>`groups.join`</sub>
- ✅ Beitritt anfragen <sub>`groups.request`</sub>
- ✅ Anfrage annehmen <sub>`groups.accept`</sub>
- ✅ Anfrage ablehnen <sub>`groups.decline`</sub>
- ✅ Gruppe anlegen <sub>`groups.create`</sub>
- ✅ Gruppe bearbeiten <sub>`groups.edit`</sub>
- ✅ Rolle eines Mitglieds ändern <sub>`groups.role`</sub>
- ✅ Mitglieder hinzufügen <sub>`groups.addusers`</sub>
- ✅ Mitglied entfernen <sub>`groups.remove`</sub>

**Rechte & Features**

- ✅ Rechteverwaltung öffnen <sub>`grants.manager`</sub>
- ✅ Recht/Feature vergeben und entziehen <sub>`grants.edit`</sub>
- ✅ Gesperrte Feature-Route zeigt Hinweis <sub>`grants.featurelock`</sub>
- ✅ Admin-Route ohne Recht verweigert <sub>`grants.unauthorized`</sub>

**Getränke**

- ✅ Getränke buchen <sub>`drinks.book`</sub>
- ✅ Offener Betrag auf Bezahlseite <sub>`drinks.payments`</sub>
- ✅ Eigene Historie <sub>`drinks.history`</sub>
- ✅ Eigene Buchung korrigieren <sub>`drinks.history.edit`</sub>
- ✅ Admin: Historie aller <sub>`drinks.admin.history`</sub>
- ✅ Admin: offene Zahlung bestätigen <sub>`drinks.admin.confirm`</sub>
- ✅ Admin: Getränke anlegen/bearbeiten <sub>`drinks.admin.manage`</sub>

**Turnierkosten**

- ✅ Kostenübersicht <sub>`costs.view`</sub>
- ✅ Kosten hinzufügen <sub>`costs.add`</sub>
- ✅ Kosten bearbeiten/löschen <sub>`costs.edit`</sub>

**Schlüssel & Material**

- ✅ Wer hat welchen Schlüssel <sub>`keys.list`</sub>
- ✅ Schlüsselverwaltung: Schlüssel anlegen/bearbeiten <sub>`keys.add`</sub>
- ✅ Schlüssel übergeben <sub>`keys.handover`</sub>

**Spiele & Rangliste**

- ✅ Spieleliste <sub>`games.list`</sub>
- ✅ Spieldetails <sub>`games.detail`</sub>
- ✅ Ergebnis melden <sub>`games.report`</sub>
- ✅ Sätze eines Spiels nachträglich korrigieren <sub>`games.sets`</sub>
- ✅ Rangliste / ELO <sub>`games.leaderboard`</sub>
- ✅ Spielverlauf eines Spielers <sub>`games.history`</sub>

**Challenges**

- ✅ Challenge-Liste <sub>`challenges.list`</sub>
- ✅ Challenge anlegen/bearbeiten <sub>`challenges.create`</sub>
- ✅ Punkte eintragen <sub>`challenges.points`</sub>
- ✅ Challenge-Rangliste <sub>`challenges.leaderboard`</sub>

**Bundesliga-Planer**

- ✅ Team wählen, Kader aus Cache, Gegner erkannt <sub>`bundesliga.team`</sub>
- ✅ Admin-Neuladen nur mit bundesliga.admin <sub>`bundesliga.admin`</sub>
- ✅ Aufstellung planen <sub>`bundesliga.lineup`</sub>
- 🟡 Live-Daten laden <sub>`bundesliga.scrape`</sub>

**Profil & Einstellungen**

- ✅ Profil bearbeiten <sub>`profile.account`</sub>
- ✅ Profilbild hochladen und zuschneiden <sub>`profile.avatar`</sub>
- ✅ Sprache wechseln (Deutsch/Englisch) <sub>`profile.language`</sub>
- ✅ Passwort ändern <sub>`profile.password`</sub>
- ✅ Benachrichtigungsthemen ein-/ausschalten <sub>`profile.notifications`</sub>
- 🟡 Kalender-Abo <sub>`profile.calendar`</sub>
- 🟡 Playerzone verknüpfen <sub>`profile.playerzone`</sub>

**Benachrichtigungen**

- ✅ Benachrichtigungsliste <sub>`notifications.list`</sub>
- ✅ Öffnen markiert als gelesen und springt zum Ziel <sub>`notifications.read`</sub>
- ✅ Alle Benachrichtigungen löschen <sub>`notifications.clear`</sub>
- 🟡 Push-Abo wird gespeichert <sub>`notifications.push`</sub>

**Administration**

- ✅ Admin-Dashboard <sub>`admin.dashboard`</sub>
- ✅ Benutzer verwalten <sub>`admin.users`</sub>
- 🟡 Benutzer benachrichtigen <sub>`admin.notify`</sub>
- ✅ Accounts/Spieler zusammenführen <sub>`admin.merge`</sub>

**Allgemein**

- ✅ Seitentitel <sub>`misc.title`</sub>
- ✅ Startseite <sub>`misc.home`</sub>
- ✅ Hilfe & Information <sub>`misc.help`</sub>
- ✅ Benutzersuche <sub>`misc.search`</sub>
- ✅ Navigation auf dem Handy <sub>`misc.nav.mobile`</sub>

**Bewusst nicht getestet**

- Datenbank-Browser (/supabase/database) — bewusst ausgenommen
- Analytics-Dashboard (/admin/analytics) — bewusst ausgenommen
- Event umwandeln (Transformation) — im UI deaktiviert (Menüpunkt disabled)
- Gruppe verlassen — keine Funktion im UI (Mutation useLeaveGroupMutation vorhanden, aber nirgends eingebunden)

</details>

**Bekannte Fehler (Test als `fixme` markiert)**

- keine

**Code-Abdeckung (E2E, Istanbul)**

| Metrik | Abdeckung | Abgedeckt / Gesamt |
|---|---:|---:|
| Zeilen | 68.95 % | 4691 / 6803 |
| Anweisungen | 67.97 % | 5354 / 7876 |
| Funktionen | 64.29 % | 1795 / 2792 |
| Verzweigungen | 53.32 % | 2200 / 4126 |

Gemessen über die im Browser geladenen Dateien (185 von 229 Quelldateien unter `src/`; 44 wurden in keinem Test geladen und zählen oben nicht mit).
<!-- E2E-STATUS:END -->

Lokal ausführen: `yarn test:e2e:ci` (lokaler Supabase-Stack muss laufen), danach `yarn test:e2e:report`.

## 🎯 Overview

Roundnet Hub is a Progressive Web App (and Capacitor store app) for Roundnet communities. Every community gets its own app: its own name, logo, colours, domain and Supabase database, all built from this one codebase. Within a community, groups (e.g. a club, a training group, a team) decide which features they use.

### Key Features

- **Trainings & events** – single events and recurring series, sign-ups, waiting lists, answer deadlines, bring lists and comments
- **Groups** – public or invite-only groups, join requests, roles and per-group features
- **Trial trainings & guests** – newcomers try out a group, also as guests via an invite link without an account
- **Games & rankings** – match results, ELO leaderboard and player history
- **Challenges** – community challenges with points and leaderboards
- **Club tools** – drinks and payments, tournament costs, keys and material, Bundesliga team view with match days, results down to every single game (your own marked) and the table, plus a line-up planner
- **Grants manager** – features and permissions per group and per user
- **Notifications** – in-app and web push, calendar subscription
- **German and English**, mobile first, installable and offline-capable

## 🏘 Communities

| Community | App | Tenant id |
|---|---|---|
| Roundnet Karlsruhe | [roundnet-karlsruhe.web.app](https://roundnet-karlsruhe.web.app) | `roundnet-karlsruhe` |
| Munich Roundnet Community | [munich-roundnet.web.app](https://munich-roundnet.web.app) | `munich-roundnet` |

A community is a tenant: an environment file (`environments/.env.<tenant>`) with its own Supabase project, Firebase Hosting target, name and icon prefix. Its look comes from:

- icons and favicons in `public/<tenant>/`,
- the primary colour in `src/styles/global.css` (`:root[data-tenant="<tenant>"]`),
- the logo in `src/utils/index.tsx`.

## 🛠 Tech Stack

### Frontend
- **React 19** - UI framework
- **TypeScript 5.9** - Type-safe development
- **Tailwind CSS 4 + shadcn/ui** - Styling and components (`src/components/ui`), icons from lucide-react
- **Vite 7** - Build tool and dev server
- **React Router 7** - Client-side routing
- **TanStack Query 5** - Data fetching and state management
- **i18next** - Internationalization
- **Leaflet** - Interactive maps
- **date-fns** - Date manipulation

### Backend & Database
- **Supabase** - Backend-as-a-Service (PostgreSQL, Auth, Storage, Edge Functions)
- **Supabase Edge Functions** - Serverless functions (Deno)
- **PostgreSQL** - Relational database with schemas: public, games, audit, notifications, util, bundesliga

### Infrastructure
- **Firebase Hosting** - Multi-site hosting (Karlsruhe, Munich, Staging)
- **GitHub Actions** - CI/CD pipelines
- **Sentry** - Error tracking and monitoring
- **Workbox** - Service Worker and offline capabilities

### Developer Tools
- **ESLint 9** - Linting
- **Prettier** - Code formatting
- **Yarn** - Package management

## 🚀 Getting Started

### Prerequisites

- **Node.js** (v18 or higher) - [Download](https://nodejs.org/en/download)
- **Yarn** (Classic 1.x) - [Installation Guide](https://classic.yarnpkg.com/lang/en/docs/install/)
- **Supabase CLI** (for database work) - [Installation Guide](https://supabase.com/docs/guides/cli)

### Installation

1. **Clone the repository**
   ```bash
   git clone https://github.com/risingwolf21/roundnet_hub.git
   cd roundnet_hub
   ```

2. **Install dependencies**
   ```bash
   yarn install
   ```

3. **Set up environment variables**
   
   Create local environment files in the `environments/` directory:
   - `.env.local` - Local development base config
   - `.env.staging.local` - Staging environment credentials
   - `.env.karlsruhe.local` - Karlsruhe production credentials
   - `.env.munich.local` - Munich production credentials
   - `.env.production.local` - Production credentials

   See [Environment Configuration](#environment-configuration) for details.

4. **Start the development server**
   ```bash
   yarn start
   ```

5. **Open your browser**
   
   Navigate to [http://localhost:5173](http://localhost:5173)

## ⚙️ Environment Configuration

The application uses environment-specific configurations located in the `environments/` directory.

### Environment Files

- `.env` - Base configuration
- `.env.staging` - Staging environment
- `.env.karlsruhe` - Karlsruhe tenant config
- `.env.munich` - Munich tenant config
- `.env.*.local` - Local overrides (credentials, API keys) - **NOT committed to git**

### Key Environment Variables

```bash
# Supabase
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_ANON_KEY=your-anon-key
SUPABASE_PROJECT_ID=your-project-id

# App Configuration
VITE_WEBSITE_NAME=App Name
VITE_SHORT_NAME=Short Name
VITE_THEME_COLOR=#0b5fff
VITE_PUBLIC_URL=https://your-domain.web.app/
VITE_ICON_PREFIX=/icons/tenant-name

# Sentry
VITE_SENTRY_DSN=your-sentry-dsn

# Feature Flags
VITE_PWA_DEV=false
```

## 📜 Available Scripts

### Development

```bash
# Start development server (default: staging mode)
yarn start

# Start with Karlsruhe production config
yarn start:rk:prod

# Start with Munich production config
yarn start:mrc:prod

# Start with staging config
yarn start:staging
```

### Building

```bash
# Build for development/default
yarn build

# Build for Karlsruhe production
yarn build:karlsruhe

# Build for Karlsruhe staging
yarn build:karlsruhe-stg

# Build for Munich production
yarn build:munich

# Build with bundle analyzer
yarn analyze
```

### Database & Supabase

```bash
# Generate TypeScript types from production schema
yarn gen-types:production

# Generate TypeScript types from staging schema
yarn gen-types:staging

# Generate TypeScript types from local Supabase
yarn gen-types:local

# Generate custom types
yarn gen-types:custom

# Push database changes to staging
yarn supabase:db:push:staging

# Push database changes to Karlsruhe production
yarn supabase:db:push:rk:prod

# Push database changes to Munich production
yarn supabase:db:push:mrc:prod

# Push to all production databases
yarn supabase:db:push:prod

# Deploy edge functions to production
yarn supabase:func:deploy:prod

# Deploy edge functions to staging
yarn supabase:func:deploy:stag
```

### Code Quality

```bash
# Format code with Prettier
yarn format
```

### Monitoring

```bash
# Upload source maps to Sentry
yarn sentry:sourcemaps
```

## 🔄 Development Workflow

### Local Development with Supabase

1. **Start local Supabase instance**
   ```bash
   npx supabase start
   ```

2. **Create database migrations**
   ```bash
   # Make changes to your local database via Supabase Studio (http://localhost:54323)
   
   # Generate migration file from changes
   npx supabase db diff -f migration_name
   
   # Or create a new migration manually
   npx supabase migration new migration_name
   ```

3. **Generate types after schema changes**
   ```bash
   yarn gen-types:local
   ```

4. **Seed local database**
   ```bash
   # Create seed file from current local data
   npx supabase db dump --local --data-only -f supabase/seed.sql
   
   # Reset and apply seed
   npx supabase db reset
   ```

   **Demo data with every feature:** `yarn db:reset:dev` resets the local stack and loads
   `supabase/seeds/dev_seed.sql` on top (groups, grants, events with attendance, games, items,
   shop, announcements, challenges, drinks, Bundesliga, notifications). Log in with
   `admin@seed.local` / `password123` (all rights); the other logins are listed at the top of the
   file. CI does not load it, so pgTAP and Playwright are unaffected.

5. **Export current schema**
   ```bash
   npx supabase db dump --local -f supabase/schema_$(date +%Y_%m_%d).sql
   ```

### Branch Strategy

- `master` - Main development branch
- `production` - Production release branch
- Feature branches - Branch from `master` for new features

### Code Style

- TypeScript strict mode enabled
- ESLint and Prettier configured
- Run `yarn format` before committing
- Commit messages should be descriptive

## 🚢 Deployment

### Environments

The application has three deployment targets:

1. **Staging** - `staging-roundnet-karlsruhe.web.app`
2. **Karlsruhe Production** - `roundnet-karlsruhe.web.app`
3. **Munich Production** - `munich-roundnet.web.app`

### Release Process

> [!IMPORTANT]
> Production deployments are triggered automatically via GitHub Actions when merging to the `production` branch.

1. **Create a Pull Request from `master` to `production`**
   
   [Create PR](https://github.com/risingwolf21/roundnet_hub/compare/production...master)

2. **Review and merge the PR**
   
   The GitHub Actions workflow will automatically:
   - Build the application for both tenants
   - Run tests (if configured)
   - Deploy to Firebase Hosting
   - Upload source maps to Sentry

3. **Monitor deployment**
   
   Check the [Actions tab](https://github.com/risingwolf21/roundnet_hub/actions) for deployment status.

### Manual Deployment

If needed, you can deploy manually using Firebase CLI:

```bash
# Install Firebase CLI
npm install -g firebase-tools

# Login to Firebase
firebase login

# Deploy to staging
firebase deploy --only hosting:staging

# Deploy to Karlsruhe production
firebase deploy --only hosting:production

# Deploy to Munich production
firebase deploy --only hosting:munich-roundnet-production
```

## 🗄 Database Management

### Supabase Schemas

The database is organized into multiple schemas:

- **public** - User profiles, teams, general data
- **games** - Game records, statistics, tournaments
- **audit** - Audit logs, change tracking
- **notifications** - Notification system
- **util** - Utility functions and helpers

### Database Migrations

All migrations are stored in `supabase/migrations/` and are version-controlled.

#### Creating Migrations

```bash
# Generate migration from local database changes
npx supabase db diff -f migration_name

# Create new empty migration
npx supabase migration new migration_name
```

#### Applying Migrations

```bash
# Apply to local database
npx supabase db reset

# Apply to staging
yarn supabase:db:push:staging

# Apply to production (both tenants)
yarn supabase:db:push:prod
```

### Type Generation

After schema changes, regenerate TypeScript types:

```bash
# For local development
yarn gen-types:local

# For staging
yarn gen-types:staging

# For production
yarn gen-types:production
```

Types are generated in `src/types/supabase-generated.types.ts`

### Database Backup

Automatic backups are configured via GitHub Actions (see workflow: `supabase_production_backup.yml`).

Manual backup:

```bash
# Full database dump
npx supabase db dump --local -f backup_$(date +%Y%m%d).sql

# Data only
npx supabase db dump --local --data-only -f seed_$(date +%Y%m%d).sql
```

## 📁 Project Structure

```
roundnet_hub/
├── .github/              # GitHub Actions workflows
├── environments/         # Environment-specific configs (.env files)
├── public/              # Static assets
├── scripts/             # Build and utility scripts
├── src/
│   ├── components/      # Reusable React components
│   ├── features/        # Feature-based modules
│   ├── hooks/           # Custom React hooks
│   ├── lib/             # Third-party library configs
│   ├── repository/      # Data access layer
│   ├── tanstack/        # TanStack Query setup
│   ├── styles/          # Tailwind styles and tenant colours
│   ├── translation/     # i18next translations
│   ├── types/           # TypeScript type definitions
│   ├── utils/           # Utility functions
│   ├── App.tsx          # Root application component
│   ├── AppRoutes.tsx    # Route definitions
│   ├── index.tsx        # Application entry point
│   └── service-worker.ts # PWA service worker
├── supabase/
│   ├── functions/       # Edge Functions (Deno)
│   ├── migrations/      # Database migrations
│   ├── tests/           # Database tests
│   ├── config.toml      # Supabase local config
│   ├── schema_*.sql     # Schema snapshots
│   └── seed.sql         # Database seed data
├── types/               # Global TypeScript types
├── firebase.json        # Firebase hosting configuration
├── package.json         # Dependencies and scripts
├── tsconfig.json        # TypeScript configuration
├── vite.config.js       # Vite build configuration
└── yarn.lock            # Yarn lock file
```

### Key Directories

- **`src/components/`** - Shared UI components
- **`src/features/`** - Feature modules (events, games, drinks, etc.)
- **`src/repository/`** - Supabase queries and mutations
- **`src/hooks/`** - Custom React hooks
- **`supabase/functions/`** - Serverless edge functions
- **`supabase/migrations/`** - Version-controlled database changes

## 🤝 Contributing

1. Create a feature branch from `master`
   ```bash
   git checkout -b feature/your-feature-name
   ```

2. Make your changes and commit
   ```bash
   git add .
   git commit -m "feat: add your feature"
   ```

3. Format code before pushing
   ```bash
   yarn format
   ```

4. Push and create a Pull Request
   ```bash
   git push origin feature/your-feature-name
   ```

5. Request review and merge to `master`

6. For production releases, merge `master` to `production` branch

## 📝 Additional Resources

- [Supabase Documentation](https://supabase.com/docs)
- [React Documentation](https://react.dev)
- [Tailwind CSS Documentation](https://tailwindcss.com/docs)
- [shadcn/ui Documentation](https://ui.shadcn.com)
- [Vite Documentation](https://vite.dev)
- [TanStack Query Documentation](https://tanstack.com/query)
- [Firebase Hosting Documentation](https://firebase.google.com/docs/hosting)

## 📄 License

Private project for the Roundnet communities using Roundnet Hub.

---

For issues and feature requests, please use the [GitHub Issues](https://github.com/risingwolf21/roundnet_hub/issues) page.
