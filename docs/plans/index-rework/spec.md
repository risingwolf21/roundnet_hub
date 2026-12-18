# Spec: one hidden Hub index, ranked within categories

Vocabulary: [`CONTEXT.md`](../../../CONTEXT.md). Decision: [ADR 0002](../../adr/0002-hidden-hub-index-ranked-within-categories.md). Background and decision table: [`plan.md`](./plan.md).

## Problem Statement

Players and trainers can't trust the index. A player's strength is spread over three numbers (RG index, an internal index starting at 1000, and a cached blend) on different scales. Players without an RG index rank like weak RG players, and strong players lose index just by playing. The cached number goes stale when the RG index changes, and the two communities use different formulas. On top of that, women's RG index comes from a separate pool that isn't comparable to the open index, and on any shared scale women on average show lower numbers, which demotivates. As a result, constellations build unbalanced matches and the leaderboard is neither fair nor motivating.

## Solution

Every player has one hidden **Hub index** on the open RG scale. It is used to balance teams and to order the rankings, and players never see the number. It starts from the RG index on the player's Playerzone profile. For a woman that is her women RG index, minus the **women gap**; her open index is never used, so playing open tournaments never lowers her start. For a player without an RG index, it starts from a **start level** (RG's divisions). Every rated match, mixed ones included, moves it with plain Elo on the **set share**, with no gender handicap. New players move faster for their first 10 matches, and changes in the RG index carry over as an **RG shift**. Players pick a **ranking category** (Open or Women). Within it they see their rank and, once the category has 10 **ranked players**, their **tier** (Bronze to Diamond). They also see a **form arrow** instead of points. Both communities share one formula, and all rated matches are replayed once at release.

## User Stories

1. As a player, I want to see my rank within my ranking category, so that I compare myself with people I relate to.
2. As a woman, I want to be ranked among women by default, so that I'm not shown at the bottom of a mixed list.
3. As a player, I want to choose my ranking category (Open or Women) in my profile, so that I'm ranked where I feel I belong.
4. As a non-binary player, I want to pick either category freely, so that the app doesn't force a gender on me.
5. As a player, I want my category preselected from my gender, so that I don't have to set it up.
6. As a player, I don't want to see my raw strength number, so that I'm motivated by my standing and not by a figure that looks low.
7. As a player, I want a form arrow showing whether I've improved over the last 30 days, so that I see progress without numbers.
8. As a player, I want a small up or down arrow next to each game in my history, so that I see which games helped me.
9. As a player in a category with 10 or more ranked players, I want to see my tier (Bronze to Diamond), so that I have a stable, motivating level.
10. As a player in a small category, I want to see my rank ("#2 of 4"), so that I have a standing even before tiers make sense.
11. As a player with fewer than 5 rated matches, I want to appear as provisional, so that I know I'll be ranked after a few more games.
12. As a player who hasn't played a rated match in 180 days, I want to drop to provisional, so that the ranking reflects active players.
13. As a player, I want to see the top of my category with rank, tier and form arrows, so that the leaderboard is fun to follow.
14. As a player who doesn't want to be publicly ranked, I want to hide myself from others' ranking lists, so that only I see my rank.
15. As a player who hides, I still want to count for team balancing, so that constellations stay fair.
16. As a trainer, I want constellations to balance teams by the Hub index, so that matches are even.
17. As a trainer, I want to see and override the Hub index of players in constellations for this session, so that I can judge and adjust the balance.
18. As a player with an RG index, I want my Hub index to start there, so that my app strength matches my official one.
19. As a woman, I want my start to be my women RG index minus the women gap, so that I start on the same scale as everyone I'll play against.
20. As a woman who plays open tournaments, I want my start to stay based on my women RG index, so that playing open never makes me regret it.
21. As a player without an RG index, I want to pick my RG division (Basic, Intermediate, Advanced, Contender) at sign-up or in my profile, so that I start at a sensible level.
22. As a player who never picks a division, I want to start at RG's "no division" value, so that I start in the middle.
23. As an admin, I want to change a player's start level, so that I can correct a wrong self-assessment.
24. As a player whose start level or RG source changed after playing, I want all matches replayed from the new start, so that my index is consistent.
25. As a player whose RG index moves after a tournament, I want my Hub index to move by the same amount, so that official results count without losing app results.
26. As a player, I want a 2:0 win to count more than a 2:1 win, so that dropping a set against weaker opponents has a cost.
27. As a player, I want a 1:1 to count as a draw and points inside sets ignored, so that tight sets don't decide everything.
28. As a strongly favoured player, I accept a small loss after a narrow win, so that the system stays honest.
29. As a new player, I want my index to move faster in my first 10 matches, so that I reach my level quickly.
30. As an established player with a new partner, I want my change to use my own speed, so that the newcomer's fast start doesn't swing my index.
31. As a woman playing mixed or open matches, I want those games to count fully with no handicap, so that my index reflects how I actually play.
32. As a player reporting a match with a new guest, I want to pick the guest's division instead of typing a number, so that nobody can invent a rating.
33. As a trainer adding a guest to constellations, I want to type their index (prefilled 1200, 950 for women), so that guests are placed where I think they belong and keep that start.
34. As a player, I want unrated matches to keep not counting, so that practice stays practice.
35. As an admin, I want deleting or correcting a rated match to undo its effect, also on the matches played after it, so that mistakes leave no trace.
36. As an admin, I want to adjust the women gap, so that the community can correct it if it proves wrong.
37. As Karl, I want the one-time replay at release to run only with my go for each community, so that no production data changes without permission.
38. As a German or English user, I want all new texts in my language, so that the app stays fully translated.
39. As a phone user, I want the leaderboard tabs, pickers and arrows to work at 360 px, so that they're usable on small screens.

40. As a community admin, I want to decide per community whether every player sees the ranking, so that Karlsruhe can show it while Munich keeps it closed.
41. As a player in a community with a closed ranking, I want no ranking page, ranks, tiers, form arrows or category picker, so that the app doesn't push competition there.
42. As a trainer, I want to set two players as opponents in constellations, so that they play against each other every round.

## Implementation Decisions

- **RG data:** unchanged. The player profile fetch reads the RG index of the Playerzone profile badge, which is the women RG index for women. The open index of women is not fetched (Karl, 2026-12-17: women must not lose start index by playing open).
- **Player record:**
  - one Hub index replaces the internal index and the cached effective rating
  - new fields: start level (Basic, Intermediate, Advanced, Contender; nullable) and ranking category (Open or Women; defaults from gender)
  - the rated match count stays
- **Config:** shared by both communities. K for new players is 40, K for established players is 20, and the new-player match count is 10. The women gap is adjustable by an admin. The blend weights, RG offset and scale, gender offsets and upset bonus are removed.
- **Start index module:** the profile RG index; for women minus the women gap. Without one, the start level's RG start value (1000, 1100, 1250 or 1400, and 1200 for none), minus the women gap for women.
- **Match rating module:** team index is the average of both players. Expected score is Elo with 400. Result is the set share. Each player's change is their own K times (result − expected). One lock for all rating writes. (The old match prediction function was never used by the app and is dropped.)
- **Replay module:** a full chronological replay from start indexes, used at release and whenever a player's start source changes (first RG link, RG index removed, start level or gender change), when a guest is merged into a member, when the women gap changes, and when the sets of a match are corrected or deleted while later rated matches exist (correcting the latest match just undoes and recalculates it). 46 s for 50k matches is acceptable.
- **RG shift:** when the RG index a player's start comes from changes value, the Hub index moves by the same delta. The history records it but doesn't show it to players.
- **Ranking view:**
  - per ranking category: ranked players (at least 5 rated matches, a setting in the config, one in the last 180 days) get a rank, and a tier (5 equal slices) once the category has at least 10 ranked players
  - everyone else with at least one rated match is provisional; players without a rated match are not listed
  - form arrow from the Hub index change of rated matches over 30 days (RG shifts don't count)
  - players with the hide switch are left out of other players' results, including positions and counts, so others see no gaps; a hidden player sees their own place among the listed players
  - the Hub index is never exposed to players
  - computed live
- **Hub index visibility:** readable only through constellations, for holders of the constellations permission and admins. Removed from profile, leaderboard and history payloads.
- **Ranking access:** ranks, tiers, form arrows and the category picker only for `games.admin` and constellation rights, or for everyone when the tenant's app_config `ranking_public` is `'true'`; enforced in the database (`games.can_see_ranking()`). App config loads once at sign-in.
- **Start level visibility:** only the player themselves and `games.admin` holders can read a start level.
- **Match creation API:** new guests take a start level; only people with constellation rights may also give a new guest a typed start index (0 to 3000), which then wins over the level.
- **Women gap:** measured once, read-only, from members with both RG indexes. It is seeded into the config by the migration or as a separate write, with Karl's go.
- **UI:**
  - leaderboard tabs Open and Women (rank, tier, form arrow, provisional section)
  - profile pickers for ranking category and start level (start level only without an RG index)
  - admin can edit a player's start level
  - game history shows results with a small arrow
  - the score-entry guest dialog uses the division picker; constellations use a number field per player and in the guest sheet, plus an opponents rule
  - profile shows "#3 of 12" in the category plus tier, or "provisional" with what is missing (matches left to 5, or a match in the last 180 days), instead of the index; the RG index stays as today
  - de and en texts, 360 px first, following the design philosophy
- **Release:** the migration changes schema and functions only. The one-time replay runs per tenant only with Karl's go.

## Testing Decisions

- A good test drives only the public games database API: create or delete matches with sets, set or change RG indexes, set a start level or ranking category, toggle hide. It then asserts on observable outputs: the ranking view (rank, tier, provisional, arrow), the constellation-visible Hub index and the match count. No internal helpers, no intermediate values.
- **Main seam: the games database API, tested with pgTAP.** It covers:
  - set share and 1:1, per-player K, no gender effect
  - each start index path (RG, women RG minus gap, division, division minus gap, none)
  - RG shift, and replay on a new start source (also when the value stays the same)
  - delete-undo, replay after deleting an older match, unrated matches
  - form arrow ignores RG shifts, players without rated matches are not listed, start level visibility
  - ranked/provisional with both the 5-match and the 180-day rule
  - tiers off below 10 and on at 10
  - hide switch visibility
  - the Hub index not readable by a normal player

  Prior art: the existing ELO calculation, admin delete games and constellations page match tests in the DB suite.
- **UI seam: Playwright.** Choosing a ranking category and a start level in the profile and at sign-up, the leaderboard tabs with a provisional section, reporting a match with a new guest and their division, an admin correcting a start level, and the women gap input. Update the games and profile specs for renamed or removed texts (index numbers, trend values), and add coverage-manifest entries. Dispatch the Playwright workflow on the branch before asking for a merge.
- **Unit tests (Vitest)** only for components with their own logic, such as the picker defaults and tier/rank formatting.

## Out of Scope

- Glicko-2 or TrueSkill.
- Seasonal or participation points.
- Weekly snapshots of ranks.
- Score margin inside sets.
- Inactivity decay of the Hub index itself (inactivity only affects ranked status).
- Changing Roundnet Germany data or how often it's fetched.
- The other security-audit follow-ups.

## Further Notes

- As of 2026-12-17: 13 rated matches in Karlsruhe, 31 in Munich. Women with 5+ rated matches: 0 in Karlsruhe, 1 in Munich. Tiers will stay off for a while.
- Full-replay benchmark (local Postgres 16): 0.1 s / 1k, 2 s / 10k, 46 s / 50k matches.
