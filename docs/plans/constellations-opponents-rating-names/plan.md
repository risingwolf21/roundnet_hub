# Constellations: fixed opponents, planning index, last names

Yannic, 2026-12-18: three additions to the constellations tool (training dialog and /constellations page,
both use `ConstellationsBoard`). Decisions settled with Yannic in the project thread (grill session).

1. Besides "play with" (today: **Feste Teams**) also "play against".
2. Shift a single player's index **only for planning** by ± X. Saved matches and the rating calculation
   are not affected.
3. Constellations show the last name, not only the first name.

## Decisions

### 1. Feste Gegner

1. New rule **Feste Gegner** in the Regeln card, built like Feste Teams: a `ToggleRow` with a list of
   pairs ("Lisa Schmidt gegen Jonas Becker", trash button) and two player selects + add button.
2. Hard rule: a pair always lands in the **same match on opposite teams**, every round.
3. If one of the pair has to sit out, both sit out (like a fixed team).
4. Each player has **at most one** fixed opponent. The selects hide players who already have one, and a
   pair that is a fixed team cannot also be opponents (and the other way round).
5. Works together with Feste Teams: a fixed team can have a fixed opponent; the group of four is then
   that team, the opponent and one more player.
6. Matches with a pair show an info badge "Lisa gegen Jonas" on the court, like the "wieder" badge
   (badges keep first names for space).
7. Pairs live only in the board's settings (not saved); a pair whose player is switched off is ignored.

Generator (`constellationGenerator.ts`): new option `fixedOpponents: Team[]`. Bench selection keeps
pairs together; group building seeds a group with each pair (plus its fixed team mates) and fills the
rest; the team split only tries splits that put the pair on opposite sides. The opponent-history penalty
is skipped for these pairs.

### 2. Index anpassen (per player, planning only)

1. Anyone who creates constellations can do it; no new permission.
2. **Per player, no global switch.** Tapping a player's index in the Spieler card opens a free-text
   field (e.g. `-50`, `+80`) **only in that row**, hint "Nur für die Auslosung heute", ✕ resets to 0.
   Leaving the field closes it again.
3. An adjusted row shows the real index struck through and the planning index next to it
   ("~~1240~~ 1190") and "Index angepasst" in its description. The card hint counts adjusted players.
4. The offset is a separate field (`ratingOffset`) on `RosterPlayer`; `rating` stays the real index.
   Only the draw (`drawRound` / `generateRound`) and Ø / Δ in the match cards use `rating + ratingOffset`.
5. Saving ignores the offset: `saveRoundMatches` keeps sending the real `rating` (start index of players
   the match creates), the ELO calculation never sees it. Nothing is written to the database. A test
   pins this down.
6. It lasts for all rounds of the session: on /constellations in the device session (local storage, like
   the roster), in the training dialog until it is closed.
7. No marker in the match cards. Note for later: Ø / Δ should become visible to admins only (not part
   of this change).
8. Players without an index keep their level picker (Anfänger / Mittel / Fortgeschritten) as the way to
   set their planning strength; the offset field is only on players with an index.

### 3. Names

1. Everywhere the board shows a player in a match, the bench or the fixed team / opponent lists, it shows
   the **full name**.
2. A name longer than **16 characters** becomes first name + initial of the last name:
   "Maximilian Schneider" → "Maximilian S.". The initial is the first character of the whole last name:
   "Lena van der Berg" → "Lena v.".
3. Names without a last name (e.g. typed-in guest "Tom") stay as they are.
4. The player list (Spieler card) keeps the full name as today.
5. Team names of saved matches (Spiele tab, "Anna/Ben") stay first names.

## Screens (built, 360 px)

| Matches: full names, "Maximilian S.", opponent badge | Regeln: Feste Gegner |
| --- | --- |
| ![](01-matches-names.png) | ![](02-rules-opponents.png) |

| Typing an adjustment for one player | Two players adjusted |
| --- | --- |
| ![](03-rating-adjust.png) | ![](04-rating-adjusted.png) |

Mockup from the planning stage: [mockup.html](mockup.html).

## Steps

1. Names: `displayName(name)` helper (full name, over 16 characters first name + initial) replacing
   `firstName` in the board's match, bench and rule lists; unit tests.
2. Generator: `fixedOpponents` option incl. bench, grouping and split; unit tests in
   `constellationGenerator.test.ts` (pair always opposite, together on the bench, with fixed teams).
3. Board: Feste Gegner rule UI with filtered selects, opponent badge; component test.
4. Board: `ratingOffset` per player, inline field in the row, planning rating in draw and Ø / Δ,
   persisted in the page session; test that `saveRoundMatches` sends the real rating.
5. i18n (de/en), screenshots of the real screens at 360 px, PR ready for review.
