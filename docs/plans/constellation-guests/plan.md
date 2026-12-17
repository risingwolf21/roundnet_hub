# Guests in constellations

Karl, 2026-12-17: add guest players when building constellations, not only existing app users.
Kept separate from the index rework (PR 205); the level picker uses the same three levels so
PR 205 only has to change where the numbers come from.

## Decisions

1. Guests on both screens: the training dialog and the /constellations page.
2. "Gast hinzufügen" opens a sheet: name, skill level (Anfänger / Mittel / Fortgeschritten =
   25 / 50 / 75 % percentile of the community's RG indexes, default Mittel) and gender (m/w).
3. While typing, guests who already played with that name are offered to take over; adding
   anyway creates a new guest.
4. "Spieler hinzufügen" also lists guests with at least one game, in their own "Gäste" section.
   They come with their real index and gender.
5. A new guest is created on save with the level's index as start index and the picked gender
   (`add_match_with_sets` gets `player_genders`).
6. Training dialog: guests who already played in this training come back into the list when it
   is reopened. Guests never join the event's attendance.
7. Attendees without an index pick a skill level too (was a free number, default 1000).

## Screens (360 px)

| Players with a level picker | Guest sheet: existing guest | Guest sheet: new guest |
| --- | --- | --- |
| ![](01-training-players.png) | ![](02-guest-sheet-existing.png) | ![](03-guest-sheet-new.png) |

| Picker with guests | Training with guests |
| --- | --- |
| ![](04-picker-guests.png) | ![](05-training-with-guests.png) |
