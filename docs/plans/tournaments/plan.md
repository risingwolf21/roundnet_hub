# Tournament list

Status: **plan only** (Karl, 2026-12-24). Nothing is built until Karl decides.

## Goal

One place that answers: which tournaments are coming up, who from the club goes, who still needs a
partner, and who has a free seat in the car. Signing up stays on Playerzone.

## The worry: is it too much?

The "Mehr" panel already has many entries, so this plan adds **none**.

![Ways in](entry.png)

| Way in                                                              | For                                          | Against                                       |
| ------------------------------------------------------------------- | -------------------------------------------- | --------------------------------------------- |
| **A: switch on "Termine"** (recommended)                            | No new entry. Tournaments are dates too.     | One more row at the top of the busiest page.  |
| **B: card on the start page**, only when someone from the club goes | Seen without searching, invisible otherwise. | Alone it is no way to be the first one to go. |
| C: own entry in "Mehr"                                              | Easy to build.                               | The panel gets longer, which is the worry.    |

Recommendation: **A first.** Add B later if people use it.

It is a feature that is switched on per group (`tournaments`), like the shop. Groups without it see no
switch and "Termine" looks as it does today. So it can start with one group and be turned off again
without a release.

## Screens

![List, tournament, sheet](screens.png)

Names and numbers are made up, the tournaments are real.

- **List:** by month, "Alle" or "Wir sind dabei". Each row shows who goes and free seats, if any.
- **Tournament:** date, place with route, link to Playerzone, "Ich bin dabei", people from the club, cars.
- **After "Ich bin dabei":** two optional switches, "Ich suche noch einen Partner" and "Ich fahre mit dem Auto"
  (seats, departure, place).

## Where the tournaments come from

The official Playerzone calendar feed (`/tournament/calendar-feed`, no login). Checked on 2026-12-24:
504 entries in total, 22 of them upcoming, with name, dates, place and link.

- It includes tournaments abroad (Basel, Aarhus, Utrecht). They stay in the list.
- Entries named "Turnierblocker" only reserve a date. They are left out.
- The feed does not say who takes part. The app only knows who tapped "Ich bin dabei", so the page says
  "aus dem Verein" and never claims that somebody is registered.
- A nightly job reads the feed. When a tournament disappears from it, the app marks it "nicht mehr im
  Kalender" if somebody goes, and removes it otherwise.

## Build it in two steps

1. **Small version:** list, "Ich bin dabei", who goes. Enough to see whether people use it.
2. **Partner and cars:** the two switches, "Anfragen" and "Mitfahren", and the pushes below.

Go on to step 2 only if step 1 is used. Suggested bar: after four weeks, at least five people have
tapped "Ich bin dabei" for a tournament.

## Pushes (step 2)

| When                                       | Who gets it               |
| ------------------------------------------ | ------------------------- |
| Someone takes or leaves a seat in your car | the driver                |
| The driver withdraws the car               | the people who had a seat |
| Someone asks to be your partner            | the person who is looking |
| Your partner request is accepted           | the person who asked      |

One new topic, "Turniere", which can be switched off in the profile. **No** push for new tournaments, for
"Ich bin dabei", or as a reminder.

## Data

- `tournaments`: feed id, name, start and end date, place, link, last seen in the feed. Written only by the job.
- `tournament_participants`: tournament, user, looking for a partner, partner. One row per person.
- `tournament_rides`: tournament, driver, free seats, departure time and place (step 2).
- `tournament_ride_passengers`: ride, user. The database refuses more passengers than seats (step 2).

Everyone in a group with the feature sees participants and rides. People change only their own rows. Guests
are blocked. The existing page for tournament costs stays as it is; linking the two is not part of this.

## Tests

Unit test for reading the feed (folded lines, one-day and two-day tournaments, "Turnierblocker"), database
tests for who sees and changes what and for full cars, one Playwright test per step.

## Open questions for Karl

1. Way in: A, B, or both? Recommended: A.
2. Start with the small version? Recommended: yes.
3. Which group tries it first? Recommended: the group whose members already play tournaments.
