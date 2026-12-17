# Spec: one Hub index on the RG scale

Vocabulary: [`CONTEXT.md`](../../../CONTEXT.md). Decision: [ADR 0001](../../adr/0001-one-hub-index-seeded-from-rg.md). Background and the decision table: [`plan.md`](./plan.md).

## Problem Statement

Players and trainers can't trust the index. A player's strength is spread over three numbers (RG index, an internal index starting at 1000, and a cached blend of both) that live on different scales. Players without an RG index rank like weak RG players. Strong players lose index just by playing, because the blend gives the internal index more weight over time. A player who links an RG ID, or whose RG index changes, often keeps showing a stale number such as exactly 1000. As a result, constellations build unbalanced matches, and the leaderboard doesn't reflect who is actually strong. The two communities also use different formulas.

## Solution

Every player has exactly one **Hub index**, shown in the app as "Index", on the same scale as the RG index. Their **start index** is their RG index or, without one, the value of their **start level** (beginner / intermediate / advanced, set from the community's RG spread; the median is used when nobody picked a level). **Rated matches** move the Hub index with plain Elo. The result is the **set share**, so a clean 2:0 counts more than a 2:1, and points inside sets don't matter. New players move faster for their first 10 rated matches. When the official RG index changes, the Hub index moves by the same amount (**RG shift**), shown as its own row in the history. Players with fewer than 5 rated matches are listed as **provisional** instead of ranked. Both communities use the same formula; only the gender offsets stay a per-community setting. On release, all rated matches are replayed once with the new formula.

## User Stories

1. As a player with an RG index, I want my Index to start at my RG index, so that my app strength matches my official strength from day one.
2. As a player without an RG index, I want to pick a start level when I sign up, so that I'm not ranked as weaker than I am.
3. As a player without an RG index, I want to pick or change my start level in my profile later, so that I can fix a wrong first guess.
4. As a player without an RG index who never picked a level, I want to start at the community median, so that I land in the middle and not at the bottom.
5. As a player with an RG index, I don't want to see a start level picker, so that I'm not asked for something that doesn't apply to me.
6. As an admin, I want to change a player's start level, so that I can correct a newcomer who under- or overrated themselves.
7. As a player whose start level was changed after I had played, I want my matches recalculated from the new start, so that my Index is as if I had started there.
8. As a player who links an RG ID after already playing, I want my matches recalculated from my RG index, so that my history is consistent with my real strength.
9. As a player whose RG index changes after a tournament, I want my Index to move by the same amount, so that official results count without losing my app results.
10. As a player, I want to see an "RG update" row in my game history when my RG index moved my Index, so that I understand why my number jumped.
11. As a player, I want RG updates included in my 30-day trend, so that the trend matches the change in my number.
12. As a player, I want my Index to rise when my team wins more sets than expected, so that good results are rewarded.
13. As a player on a strongly favoured team, I want a 2:1 win to count less than a 2:0 win, so that dropping a set against weaker opponents has a cost.
14. As a player on a strongly favoured team, I accept a small Index loss for a narrow win, so that the index stays honest.
15. As a player, I want a 1:1 match to count as a draw, so that tight points inside sets don't decide it.
16. As a player, I want points inside a set to be ignored, so that 21:19 and 21:5 count the same.
17. As a new player, I want my Index to move faster in my first 10 rated matches, so that I reach my real level quickly.
18. As an established player partnered with a newcomer, I want my own change to use my own speed, so that the newcomer's fast start doesn't swing my Index.
19. As a player, I want a team's strength to be the average of both players, so that a strong and a weak player together count as one medium player.
20. As a player in a community with gender offsets, I want mixed and women's teams adjusted by the community's offset, so that matches across categories are predicted fairly.
21. As a player in a community without gender offsets, I want no adjustment, so that our community's choice is kept.
22. As a trainer using constellations, I want teams balanced by the Hub index, so that matches are even for everyone, with or without an RG index.
23. As a trainer adding a guest to constellations, I want to pick the guest's start level instead of typing a number, so that guests are placed sensibly and nobody can invent a rating.
24. As a player reporting a match with a new guest, I want to pick the guest's start level, so that the guest starts on the same scale as everyone else.
25. As a player, I want unrated matches to keep not changing anyone's Index, so that practice games stay practice.
26. As a player on the leaderboard, I want only players with at least 5 rated matches ranked, so that one lucky game doesn't put someone on top.
27. As a provisional player, I want to see myself in a provisional section below the ranking, so that I know I'll be ranked after a few more matches.
28. As a player, I want my profile to show my Index and my RG index side by side, so that I can compare app and official strength.
29. As a player who hides their rating, I want my Index and RG index to stay hidden from others, so that the existing privacy option keeps working.
30. As an admin, I want deleting a rated match to undo its effect on all four players, so that a wrong match doesn't leave traces.
31. As an admin, I want all rated matches replayed once with the new formula when the feature is released, so that everyone's Index follows the same rules.
32. As Karl, I want the replay to run only after I give the go for each community, so that no production data changes without my permission.
33. As a German or English user, I want every new text (start level, provisional, RG update) in my language, so that the app stays fully translated.
34. As a phone user, I want the start level picker and the provisional section to work at 360 px, so that they're usable on small screens.

## Implementation Decisions

- **Player record:** one Hub index field replaces the internal index and the cached effective rating. A nullable start level (beginner / intermediate / advanced) is added. The rated match count stays and drives the K factor and the provisional status.
- **History:** each history row has a kind, either match or RG update. RG update rows have no match, and record the old and new Hub index. The 30-day trend sums both kinds.
- **Config per community:** the gender offsets (men / mixed / women), K for new players (40), K for established players (20), and the new-player match count (10). The RG blend weights, RG offset/scale and upset bonus are removed.
- **Start index module** (one database function): RG index if present; otherwise the start level mapped to the community's 25th / 50th / 75th RG percentile, computed live from the community's players with an RG index; otherwise the 50th percentile.
- **Match rating module** (replaces the current match physics and apply functions):
  - team index = average Hub index of both players + gender offset of the team category
  - expected = 1 / (1 + 10^((opponent team index − own team index) / 400))
  - set share = sets won / sets played (1:1 = 0.5)
  - each player's change = own K × (set share − expected)
  - The current confidence scaling and the ±1 minimum are removed.
- **Replay module:** one function that recalculates a single player's history from their start index, and one that replays everything from scratch. Both process rated matches in chronological order. A single-player replay has to recalculate every match after the player's first one, because their opponents' later numbers depend on the result. With about 50 rated matches in total, a full replay is acceptable for single-player replays, and that's the implementation choice.
- **Triggers:**
  - RG index goes from empty to a value, or the start level changes for a player with a rated match: full replay.
  - RG index changes from one value to another: RG shift, plus an RG update history row.
  - RG index is reset because the RG ID changes: treated like a first link once the new value arrives.
- **Match creation API:** new players or guests take a start level instead of a numeric start rating. This closes the security-audit follow-up about arbitrary start ratings.
- **Leaderboard view:** players with 5 or more rated matches are ranked, and the others are returned with a provisional flag and no position. The hidden-rating rules stay as they are.
- **Prediction:** the match prediction used on the match page uses the same match rating module.
- **UI:**
  - start level picker on sign-up and in the profile (only without an RG index)
  - admin can edit a player's start level
  - guest dialog in match reporting and the "missing index" prompt in constellations use the level picker
  - leaderboard gets a provisional section
  - game history shows RG update rows
  - profile shows Index next to RG index
  - All texts in de and en, built 360 px first, following the design philosophy.
- **Release:** the migration changes schema and functions only. The one-time full replay per community runs only with Karl's explicit go.

## Testing Decisions

- A good test drives the system only through the public database API (create a match with sets, delete a match, set or change a player's RG index, set a start level), then asserts on observable outputs: the player's Hub index, the rated match count, history rows and the leaderboard view. Tests never call internal helpers or assert intermediate values.
- **Main seam: the games database API**, tested with pgTAP. It covers the set share, per-player K (newcomer and established partner), gender offsets on and off, the start index (RG, each level, median fallback), RG shift and its history row, replay on first RG link and on a start level change, delete-undo, unrated matches, and the leaderboard threshold. Prior art is the existing ELO calculation, admin delete games and constellations page match tests in the DB test suite, which already mock authorization and set up four players.
- **UI seam: Playwright**, for the user flows:
  - picking a start level in the profile
  - reporting a match with a guest via the level picker
  - leaderboard provisional section
  - an RG update row in the history

  This requires updating the existing games and profile specs for renamed texts, and new coverage-manifest entries. Prior art is the existing games spec (report, leaderboard, history, constellations).
- **Unit tests (Vitest)** only where a component has its own logic, such as the level picker defaulting or constellations falling back to a level for missing players.
- Before asking for a merge, dispatch the Playwright workflow on the branch and link the green run.

## Out of Scope

- Changing how the RG index itself is fetched from Playerzone, or how often.
- Score margin inside sets, or any weighting of points.
- Inactivity decay of the Hub index.
- Separate indexes per category (men / mixed / women).
- Showing win probabilities before a match is played (beyond the existing prediction).
- The other security-audit follow-ups, apart from the arbitrary guest start rating.

## Further Notes

- Data volume as of 2026-12-17: 13 rated matches in Karlsruhe and 31 in Munich. Single-player replays done as full replays stay cheap at this size. Revisit if volume grows by orders of magnitude.
- Start level values today: Karlsruhe ≈ 1040 / 1205 / 1315, Munich ≈ 1255 / 1380 / 1460. They change as the RG data changes.
- Munich turned the gender offsets off on purpose, so keep them at 0 there.
