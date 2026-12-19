# Live updates (Supabase Realtime): decisions

Research: [research.md](research.md). Decided with Karl on 2026-12-19.

- **Goal:** both. Data is fresh when you come back to the app, and some screens update while you watch.
- **Reload on return to the app** only for events, event details (incl. attendance), comments and announcements. Permissions reload on every return.
- **Live permissions**, as accurate as possible: grants reload on any change to direct grants, the user's group memberships, group permissions or group features (removals included). A page the user just lost access to shows the existing "feature locked" screen in place.
- **Live constellations:** published rounds only (they are matches of the event). The round being built stays on the trainer's phone.
- **Live matches:** match page, the event's games tab and the games list. Two people saving a score: the last save wins.
- **Dropped connection:** quiet. Reconnect, then reload what the channel covers. Only a channel that never subscribed (e.g. table not published) goes to Sentry.
- **One PR.**

How it works: `src/lib/useLiveInvalidate.ts` subscribes to Postgres Changes and invalidates TanStack queries (no payload rendering). Migration `20261219110000_realtime_publication` puts the tables into `supabase_realtime` in both tenants (before this, Karlsruhe published nothing). Cost stays on the Free plan (see research).
