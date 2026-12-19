# Live updates (Supabase Realtime): decisions

Research: [research.md](research.md). Decided with Karl on 2026-12-19.

- **Goal:** both. Data is fresh when you come back to the app, and some screens update while you watch.
- **Reload on return to the app** only for events, event details (incl. attendance), comments and announcements. Permissions reload on every return.
- **Live permissions**, as accurate as possible: grants reload on any change to direct grants, the user's group memberships, group permissions or group features (removals included). A page the user just lost access to shows the existing "feature locked" screen in place.
  Built via a signal table (`user_grants_changed`, migration `20261219120000_grants_live_signal`): triggers bump the affected users' rows and each client listens only to its own row. The grant tables themselves are not published, because Realtime sends DELETEs (primary key: user + grant / user + group) to every listener without RLS.
- **Live constellations:** published rounds only (they are matches of the event). The round being built stays on the trainer's phone.
- **Live matches:** match page, the event's games tab and the games list. Two people saving a score: the last save wins.
- **Dropped connection:** quiet. Reconnect, then reload what the channel covers. Only a channel that never subscribed goes to Sentry: a refused join, or the server's `postgres_changes` system error (e.g. table not published). Timeouts are not reported, since offline starts would flood Sentry.
- **One PR.**

How it works: `src/lib/useLiveInvalidate.ts` subscribes to Postgres Changes and invalidates TanStack queries (no payload rendering). Migration `20261219110000_realtime_publication` puts the tables into `supabase_realtime` in both tenants (before this, Karlsruhe published nothing). Cost stays on the Free plan (see research).
