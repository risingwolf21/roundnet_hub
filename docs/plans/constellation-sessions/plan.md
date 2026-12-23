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

## Steps

1. Karl picks the screens.
2. Database: sessions, participants, wishes and rounds, with access rules and tests.
3. Session page for players: take part, break, wishes, rounds.
4. Session page for admins: draw with wishes, publish, end. Remove the old dialog and the device-only page.
5. Entry on the event page and home page, closing at midnight, Playwright tests.
