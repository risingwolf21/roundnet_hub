# Constellation sessions: players join and enter wishes themselves

Status: decisions made with Karl on 2026-12-23. Screens not picked yet, nothing built.

## Goal

Not everyone at a training wants to play constellations the whole time. Players take part themselves, take a break when
they want to play freely, and enter whom they want to play with or against. The admin's draw takes that into account.

## Today

- The event dialog draws from everyone who is attending. Fixed teams and opponents are typed in by the admin and are
  gone once the dialog closes. Saving a round creates its matches at once.
- The separate page `/constellations` keeps its players and rounds on the admin's device only.

## Terms

These go into `glossary.md` once the feature is built.

- **Session**: the constellations of one event or one occasion, with its players, wishes and rounds.
- **Break** (Pause): a player's own choice not to be drawn for now.
- **Sitting out** (Aussetzen): no place in a round. The app calls this "Pausieren" today; that text changes.
- **Wish**: one person to play with, and one to play against.

## Decisions

**Session**

- Constellations become a feature of their own. One session page replaces the event dialog and the device-only page.
- An event with constellations switched on has its session automatically. A session without an event is created by an
  admin for a group.
- Only the admin draws and publishes rounds. Publishing is always its own step and creates the matches.
- The admin ends the session. If that is forgotten, it closes at midnight of the same day.
- Rights stay as they are: `event.create.constellations` for events, `constellations.use` for sessions without one.

**Taking part**

- Whoever is attending the event is in the session automatically. Everyone else who can see the event through their
  group can join by hand, also without an answer or when the event is full.
- Joining never changes the answer to the event.
- The admin can still add people by hand (guests, people without the app).
- A break gives no priority afterwards. Sitting out still does.
- Someone leaves or takes a break while a round is drawn: the admin has to shuffle again before publishing. After
  publishing, a break counts from the next round.

**Wishes**

- Two wishes per player, both optional: play with X, play against X. Only people in the session or attending the event
  can be chosen.
- A wish is preferred, never guaranteed. The level setting and the admin's rules beat it: two strong players who want
  to play together have to wait during a mixed round.
- An open wish is kept for the next rounds. A fulfilled wish is deleted.
- Only the player and the admins who draw see a wish.
- Nets, level, gender and the other rules stay with the admin.

**What players see**

- Who plays, who is on a break, and all published rounds, with their own match first.
- Not the index, other people's wishes or unpublished rounds.
- Entry through the event page and the home page. No new tile in the "Mehr" panel.
- Push as today: one per created match, none for joining, breaks or sitting out.

## Variety at the net (separate PR 254)

Karl asked that the same people don't meet at a net again and again. Munich, 22 December (23 players, 5 rounds): a
quarter of all meetings from round 2 on were repeats, half of them directly from the round before. Cause: a former
partner who became an opponent counted as someone new, and earlier opponents hardly counted. PR 254 counts every
earlier meeting. In a simulation (22 players, 5 rounds) direct repeats fall from 32 % to 15 % in homogeneous rounds and
from 9 % to 4 % in mixed ones. The price, accepted by Karl: levels at one net are a bit further apart.

## Assumptions to confirm

- A player's own choice wins over the event: whoever joined by hand stays in after declining the event; whoever was in
  only through attending drops out with it.
- When a wish and variety conflict, the wish wins, because it is deleted after one round anyway.

## Screens to pick from

The variants can be combined freely. Source: `mockup.html`.

### Players

![Entry on the event page](1-einstieg.png)
![Session page](2-session-seite.png)
![Entering wishes](3-wuensche.png)
![Taking part and breaks](4-pause.png)

### Admin

![Drawing](5-auslosen.png)
![Seeing wishes](6-wuensche-admin.png)
![Someone takes a break while a round is drawn](7-pause-waehrend-auslosen.png)

## How it is built

Checked against `master` on 2026-12-23. File names are proposals.

### Database: three migrations

All new tables are in the `games` schema, with plain ids as primary keys.

1. **`…_constellation_sessions.sql`**
   - `constellation_sessions`: event (unique) or group + title, created by, ended at, changed at.
     - Nothing is created ahead for events. The row appears with the first join, break, wish or draw.
     - No nightly job: a session counts as closed once it was ended or midnight (Berlin) after the event's last day, or
       after the day it was created, has passed. One SQL function decides that and every write checks it.
   - `constellation_participants`: session, user or guest player, state (playing / break / left). Only differences are
     stored: someone attending the event without a row is playing.
   - `constellation_rounds`: session, number, rated, published at, draft pairings and who sat out. Knowing who sat out
     separates sitting out from a break, and replaces guessing rounds from a 2 minute gap between saved matches.
   - `games.match.constellation_round`: new nullable column, so a match knows its round. Older matches stay as they are.
   - Access rules: a session is visible to whoever can see its event or is in its group. Players change only their own
     state. Drafts are visible to admins only. Admin means `event.create.constellations` for event sessions and
     `constellations.use` for the others.
2. **`…_constellation_functions.sql`**
   - `constellation_session_players(session)`: attending people + joined people + guests, with their state.
   - `publish_constellation_round(round)`: in one step, checks that nobody in the round left or is on a break, creates
     the matches through the existing `games.add_match_with_sets` (push as today) and marks the round as published. All
     matches or none, instead of single ones failing.
   - Live updates: triggers on participants, rounds and the event's attendance set `changed_at` of the session, and only
     the sessions table is published to Realtime. So no deleted key can reveal who did what.
3. **`…_constellation_wishes.sql`** (second PR)
   - `constellation_wishes`: session, user, kind (with / against), wished person. One per kind.
   - Only the player and admins can read them. They are left out of the change log, which would show them to others.
   - `publish_constellation_round` deletes the fulfilled ones.

Nothing existing is changed or deleted, so no data has to be written by hand.

### App: new files

| File                                                  | Job                                                                                           |
| ----------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| `src/repository/ConstellationsRepository.ts`          | All reads and writes of sessions, participants, rounds, wishes                                |
| `src/tanstack/constellations.ts`                      | Queries, mutations and live updates                                                           |
| `src/features/constellations/SessionPage.tsx`         | `/constellations/:sessionId` and `/events/:id/constellations`, shows the player or admin view |
| `src/features/constellations/player/*`                | Own match, taking part, wishes, participants, rounds                                          |
| `src/features/constellations/admin/*`                 | Draw, rules sheet, players sheet, wishes overview, break notice                               |
| `src/features/constellations/CreateSessionDialog.tsx` | New session without an event (group, title)                                                   |
| `src/features/constellations/SessionCard.tsx`         | Card for the event page and the home page                                                     |

### App: changed files

| File                                                      | Change                                                                            |
| --------------------------------------------------------- | --------------------------------------------------------------------------------- |
| `events/dialogs/constellations/*`                         | Moves to `src/features/constellations/draw/`, in a commit of its own              |
| `drawSettings.ts`, `generateRound.ts`, `rounds.ts`        | Breaks give no priority: neither by "sat out must play" nor by having fewer games |
| `matchCosts.ts`, `generateRound.ts`                       | Wishes as a bonus, and drafts that try them on purpose (second PR)                |
| `RulesSection.tsx`, `PlayersSection.tsx`, `MatchList.tsx` | Fit into the new admin view, "Wünsche berücksichtigen", wish badge                |
| `ConstellationsPage.tsx`                                  | Becomes the admin's list of sessions, no longer stores anything on the device     |
| `EventInformation/index.tsx`                              | Card for everyone instead of the admin-only button                                |
| `HomePage.tsx`                                            | Card while a session is open                                                      |
| `AppRoutes.tsx`, `lazy-components.ts`                     | New routes                                                                        |
| `translation.de.json`, `translation.en.json`              | New texts, "Pausieren" becomes "Aussetzen"                                        |
| `supabase-types`, `dev_seed.sql`, `glossary.md`           | Regenerated types, demo session, new terms                                        |

Removed: `ConstellationsCreationDialog.tsx`, `ConstellationsBoard.tsx`, `saveRoundMatches.ts` and the round guessing in
`rounds.ts`.

### Tests

- Database: who may see and change what, publishing, closing at midnight, wishes stay secret. The lists in
  `085_security_hardening`, `110_guest_trials`, `122_audit_everything` and `151_realtime_publication` get the new tables
  and functions.
- Unit: breaks without priority, wishes against level and variety, player and admin view. The tests of the old dialog
  and page are rewritten.
- Playwright: the constellation tests in `games.spec.ts` move to a new `constellations.spec.ts`. New: join and take a
  break, admin publishes and the player sees the match, wish fulfilled and gone.

### Risks

- **Wishes in the draw** are the hardest part. The draw picks the best of 300 random drafts, and a given pair rarely comes
  up in one by chance. The drafts have to build in wishes on purpose, and a simulation has to show that level still wins.
- **On release day**, rounds kept only on an admin's device disappear. Published matches stay.
- Typed indexes stay on the admin's device for the session, because the index is hidden from players.

## Steps

1. Karl picks the screens.
2. **PR 1, sessions:** migrations 1 and 2, session page for players and admins, taking part and breaks, cards on event and
   home page, old dialog and device-only page removed.
3. **PR 2, wishes:** migration 3, entering wishes, wishes in the draw, wishes for admins.

After the release, "Konstellationen" has to be switched on for the events or series that should have a session. Rights
stay as they are.
