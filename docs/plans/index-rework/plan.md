# Index rework: one Hub index on the RG scale

Terms are defined in [`CONTEXT.md`](../../../CONTEXT.md); the core decision is
[ADR 0001](../../adr/0001-one-hub-index-seeded-from-rg.md).

## Goal

Every player has one strength number (the **Hub index**) that is fair for
balancing teams and for the leaderboard, whether or not they have an RG index.
When balancing and leaderboard fairness conflict, balancing wins.

## Why the current index feels unbalanced (read-only check, 2026-12-17)

1. **Two scales.** RG indexes run ~800–1900 (median ~1200), the internal index
   (KA) starts at 1000 and barely moves (13 rated games in Karlsruhe, 31 in
   Munich). Players without RG rank like weak RG players.
2. **Playing pulls strong players down.** The shown index blends RG and KA, with
   the KA share growing 15% → 50% over 20 games. Example: RG 1752 → 1414 after a
   recompute.
3. **Stale cache.** `effective_rating_cached` only moves by match deltas; nothing
   recomputes it when the RG index changes (several RG 1250–1600 players with no
   games show exactly 1000).
4. **Two deltas per match.** KA gets the full change, the shown index a
   confidence-scaled one (minimum ±1); the win chance uses the shown index.
5. **Tenants differ.** Karlsruhe K=20 with gender offsets, Munich K=32 without.

## Decisions (Karl, 2026-12-17)

| # | Topic | Decision |
|---|---|---|
| 1 | Purpose | Balancing and leaderboard; balancing wins on conflict. |
| 2 | Numbers | One **Hub index** on the RG scale. RG index is only the start value. |
| 3 | RG index changes | **RG shift**: Hub index moves by the same amount as the RG index. |
| 4 | Start without RG | **Start level** (beginner / intermediate / advanced); fallback = community median. |
| 5 | Tenants | One shared formula; gender offsets stay a per-tenant setting (Munich off on purpose). |
| 6 | History | Replay all rated matches once with the new formula on release (DB write only with Karl's go). |
| 7 | Name | "Hub index" in code/docs, "Index" in the UI; RG index shown beside it on the profile. |
| 8 | First RG link after playing | Replay that player's matches from the new start index. |
| 9 | Start level values | 25th / 50th / 75th RG percentile of the tenant, computed live (today Karlsruhe ≈ 1040 / 1205 / 1315, Munich ≈ 1255 / 1380 / 1460). Player picks at sign-up or in the profile; admins can change it. |
| 10 | Guests / unknown players | Same level picker when reporting a game or in constellations; no free number. |
| 11 | Speed | Per-player K: 40 for a player's first 10 rated matches, then 20. Confidence scaling and the ±1 minimum go. |
| 12 | Result | **Set share**: sets won / sets played (2:0 = 1, 2:1 = 0.67, 1:1 = 0.5). Points inside sets are ignored. A heavy favourite can lose a little despite winning. |
| 13 | Leaderboard | Ranked only with ≥ 5 rated matches; others listed below as provisional. |
| 14 | Team strength | **Team index** = average of both players + tenant gender offset. |
| 15 | Start level changed after games | Replay that player's matches from the new start index. |
| 16 | RG shift visibility | Own "RG update" row in the game history; counts towards the 30-day trend. |

## Formula

```
team_index   = (hub_1 + hub_2) / 2 + gender_offset(team category)
expected_A   = 1 / (1 + 10^((team_index_B - team_index_A) / 400))
result_A     = sets_won_A / sets_played            -- 1:1 → 0.5
delta_player = K(player) * (result_team - expected_team)
K(player)    = 40 if rated_matches(player) < 10 else 20
```

Each player gets their own delta (partners can differ when one is new).

## Steps

1. **Migration: schema.** `games.players`: add `start_level` (enum, nullable),
   rename/replace `ka_index` + `effective_rating_cached` with `hub_index`;
   `elo_history` gets a `kind` (`match` / `rg_update`) and nullable `match`.
   `elo_config`: keep `k_factor` split into `k_new`/`k_established`, gender
   offsets; drop `w_rg`, `w_ka`, `rg_offset`, `rg_scale`, `upset_bonus_per_level`.
2. **Migration: functions.** New `games.start_index(player)` (RG or level
   percentile or median), rewrite `apply_elo_for_match` with the formula above,
   `replay_player(player)` / `recompute_all_elo_from_scratch()` replaying from
   start indexes, trigger on `rg_index` change (first link or level change →
   replay player; RG change → RG shift + history row). Leaderboard view: rank
   only `matches_played >= 5`, provisional flag for the rest.
3. **add_match_with_sets:** new guests take a start level instead of a number
   (closes the security-audit item about arbitrary start ratings).
4. **UI.** Profile/sign-up start level picker (only shown without RG index);
   admin can change it; report-score guest dialog and constellations "missing
   index" use the level picker; leaderboard provisional section; history shows
   "RG update" rows. All texts de + en.
5. **Tests.** pgTAP for the formula (set share, per-player K, RG shift, replay
   on first link / level change, leaderboard threshold); unit tests for the
   pickers; Playwright: update `games.spec.ts` / `profile.spec.ts` for renamed
   texts, add a flow for picking a start level, coverage-manifest entry.
6. **Release.** After deploy, run `recompute_all_elo_from_scratch()` once per
   tenant — **only with Karl's explicit go** (DB write).

## Open questions

None left from the interview. Implementation details (exact column names,
enum labels) are settled in the build PR.
