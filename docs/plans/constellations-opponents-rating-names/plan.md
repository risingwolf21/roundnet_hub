# Constellations: fixed opponents, planning index, last names

Yannic, 2026-12-18: three additions to the constellations tool (training dialog and /constellations page,
both use `ConstellationsBoard`).

1. Besides "play with" (today: **Feste Teams**) also "play against".
2. An admin can shift a player's index **only for planning** by ± X. Saved matches and the rating
   calculation are not affected.
3. Constellations show the last name or its initial, not only the first name.

## Decisions (proposed)

### 1. Feste Gegner

1. New rule **Feste Gegner** in the Regeln card, built like Feste Teams: a `ToggleRow` with a list of
   pairs ("Lisa S. gegen Jonas B.", trash button) and two player selects + add button.
2. A pair always lands in the **same match on opposite teams**. Both play or both sit out together
   (like a fixed team), so a pair never gets split by the bench.
3. Works together with Feste Teams: a fixed team can have a fixed opponent; the group of four is then
   that team, the opponent and one more player.
4. Conflicts are blocked in the selects: a pair cannot be both team and opponents, and a player can have
   at most one fixed opponent (otherwise A gegen B and A gegen C would force B and C into one team).
5. Matches drawn from a pair show an info badge "Lisa S. gegen Jonas B." on the court, like the
   "wieder" badge for repeated partners.
6. Like fixed teams, pairs live only in the current board's settings (not saved), and a pair whose
   player is switched off is ignored.

Generator (`constellationGenerator.ts`): new option `fixedOpponents: Team[]`. Bench selection keeps
pairs together; group building seeds a group with each pair (plus its fixed team mates) and fills the rest;
the team split only tries splits that put the pair on opposite sides. Opponent pairs repeated across
rounds are fine (that is the point), so the opponent-history penalty is skipped for them.

### 2. Index für Planung anpassen

1. New rule **Index für Planung anpassen** (`ToggleRow`, hint: "Nur für die Auslosung. Gespeicherte
   Spiele und die Wertung nutzen den echten Index.").
2. While it is on, each player row shows a compact stepper (−/+ in steps of 25, tap the number for free
   input, e.g. −80) instead of the pin button. The row's description shows "1180 → 1230". The card hint
   says how many players are adjusted.
3. The offset is a separate field (`ratingOffset`) on `RosterPlayer`; `rating` stays the real index.
   Only the draw (`drawRound` / `generateRound`) and the match stats Ø / Δ use `rating + ratingOffset`.
4. Saving ignores the offset: `saveRoundMatches` keeps sending the real `rating` (it is the start index of
   players the match creates), the ELO calculation in the DB never sees it. A test pins this down.
5. Switching the rule off keeps the offsets but stops applying them; switching on again restores them.
6. Offsets live as long as the board: on /constellations in the device session (local storage, like the
   roster), in the training dialog until it is closed. They are never written to the database.
7. Adjusted players get a small "+50" marker next to their name in the match card, so everyone sees why
   a match looks unbalanced.
8. Players without an index (level picker) can be adjusted too; the offset adds on top of the level.

Who sees it: see open question 1.

### 3. Nachnamen

1. Everywhere the board shows a short name (match cards, bench, fixed team/opponent lists, "wieder"
   badges), it shows **first name + last-name initial**: "Anna M.".
2. If two players in the board (roster plus names from saved rounds) would get the same short name, both
   show the **full last name**: "Anna Meyer" / "Anna Müller".
3. Names without a last name (e.g. typed-in guest "Tom") stay as they are. Multi-part last names: see
   open question 3.
4. The player list (Spieler card) keeps the full name as today.

## Open questions

1. **Who may adjust the index?** Proposal: a new permission `constellations.adjust_rating`, granted to
   admins; trainers can get it later in the rights manager. Alternative: everyone who can use
   constellations (`constellations.use` / `event.create.constellations`), no new permission.
2. Should saved matches' team names (today "Anna/Ben", shown in the Spiele tab) also switch to
   "Anna M./Ben K."? Proposal: yes, same rule, so the Spiele tab matches what was announced.
3. Last names with several words ("van der Berg"): initial of the first word ("Lena v.") or of the main
   part ("Lena B.")? Proposal: first character of the full last name ("Lena v.") — simple and predictable.
4. Step size of the stepper: 25 proposed (index values are around 800–1500).

## Screens (360 px)

| Matches with initials, opponent badge, adjusted marker | Regeln: Feste Gegner + Index anpassen | Spieler with index stepper |
| --- | --- | --- |
| ![](01-matches-names.png) | ![](02-rules-opponents.png) | ![](03-rating-adjust.png) |

Mockup source: [mockup.html](mockup.html).

## Steps

1. Names: `shortNames(players)` helper (first name + initial, full last name on collision) replacing
   `firstName` in `ConstellationsBoard`; unit tests.
2. Generator: `fixedOpponents` option incl. bench, grouping and split; unit tests in
   `constellationGenerator.test.ts` (pair always opposite, with fixed teams, conflicts ignored).
3. Board: Feste Gegner rule UI, conflict filtering in the selects, opponent badge; component test.
4. Board: `ratingOffset`, rule toggle, stepper in the row, planning rating in draw and stats,
   permission gate; test that `saveRoundMatches` sends the real rating.
5. i18n (de/en), screenshots of the real screens at 360 px, PR ready for review.
