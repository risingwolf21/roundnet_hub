# Index rework: one hidden Hub index, ranked within categories

Terms: [`CONTEXT.md`](../../../CONTEXT.md). Decisions:
[ADR 0002](../../adr/0002-hidden-hub-index-ranked-within-categories.md)
(supersedes [ADR 0001](../../adr/0001-one-hub-index-seeded-from-rg.md)).
Spec: [`spec.md`](./spec.md).

## Goal

Every player has one strength number (the **Hub index**) that predicts results
well enough to balance teams, whether or not they have an RG index. Players never
see the number itself. They see their rank (later their tier) within their
**ranking category**, so the system is both fair and motivating.

## Why the current index feels unbalanced (read-only check, 2026-12-17)

1. **Two scales.** RG indexes run ~800–1900 (median ~1200). The internal index
   (KA) starts at 1000 and barely moves (13 rated games in Karlsruhe, 31 in
   Munich).
2. **Playing pulls strong players down.** The shown index blends RG and KA, and
   the KA share grows 15% → 50%.
3. **Stale cache.** `effective_rating_cached` is never recomputed when the RG
   index changes.
4. **Two deltas per match.** One for KA, a confidence-scaled one for the shown
   index.
5. **Tenants differ.** K and gender offsets differ between the two tenants.
6. **Women's RG index is a separate pool.** Playerzone keeps a women index
   (women and mixed tournaments) and an open index. The profile badge we scrape
   is the women index. Example from one player: women 2136, open 1441.

## Decisions (Karl, 2026-12-17)

| Topic | Decision |
|---|---|
| Purpose | Balancing and ranking. Balancing wins on conflict. |
| Number | **One Hub index** per player on the open RG scale, **hidden** from players. Trainers and admins see it in constellations only. |
| Formula | Plain Elo. Team index = average of both players. **No gender handicap.** Shared by both tenants. |
| Result | **Set share**: sets won / sets played (1:1 = 0.5). Points inside sets are ignored. A heavy favourite can lose a little despite winning. |
| Speed | Per-player K: 40 for the first 10 rated matches, then 20. |
| Start index | Open RG index. For women without one: women RG index − **women gap** (measured once from members, admin-adjustable). Without RG: **start level** = RG division start value (Basic 1000, Intermediate 1100, Advanced 1250, Contender 1400; none 1200), minus the women gap for women. |
| RG changes | **RG shift**: the Hub index moves by the same amount as the source RG index. A new source (first RG link, first open index for a woman, a changed start level) triggers a full replay. |
| History | Replay all rated matches once on release (DB write only with Karl's go). Full replays stay: 46 s for 50k matches is fine. |
| Ranking category | **Open** or **Women**, self-chosen in the profile, preselected from gender. |
| Ranked | At least 5 rated matches, one in the last 180 days. Everyone else is provisional. |
| Display | Rank within the category ("#2 of 4"). **Tiers** (Bronze … Diamond, 5 × 20%) switch on automatically at 10 or more ranked players. Computed live. |
| Progress | **Form arrow** only (30 days, and per match in the game history). No points anywhere. |
| Hide switch | "Hide my rating" means "don't list me in others' ranking". I still see my own rank and still count for balancing. |
| Rejected | Visible index; two indexes for women; gender offsets; z-scores; Glicko-2/TrueSkill (for now); seasonal participation points; weekly snapshots. |

## Formula

```
team_index   = (hub_1 + hub_2) / 2
expected_A   = 1 / (1 + 10^((team_index_B - team_index_A) / 400))
result_A     = sets_won_A / sets_played            -- 1:1 → 0.5
delta_player = K(player) * (result_team - expected_team)
K(player)    = 40 if rated_matches(player) < 10 else 20
```

## Steps

1. **Fetch both RG indexes.** `fetch-player-info` also reads the open index for
   women (Playerzone history endpoint, `ranking_id=1`). Store the women and open
   RG index separately. Do the same in the daily refresh.
2. **Migration: schema.**
   - Players get: `hub_index` (replaces `ka_index` and `effective_rating_cached`), `start_level`, `ranking_category`, open/women RG index.
   - Config: `k_new`, `k_established`, `new_player_matches`, `women_gap`. The blend weights, offsets and upset bonus are dropped.
3. **Migration: functions.**
   - start index
   - match rating (formula above)
   - full replay
   - triggers: RG shift, or replay on a new start source
   - one lock for all rating writes
   - ranking view per category: rank, tier when there are 10+ ranked players, form arrow, provisional flag, hide switch
   - match prediction uses the same module
   - `add_match_with_sets` takes a start level for new guests, not a number
4. **Measure the women gap** from members with both RG indexes (read-only), and seed the setting.
5. **UI.**
   - start level picker (sign-up and profile, only without an RG index)
   - ranking category picker in the profile
   - leaderboard tabs Open / Women with rank, tiers and form arrows, and a provisional section
   - game history shows results and a small arrow
   - guest and constellation "missing index" prompts use the level picker
   - texts in de and en, 360 px first
6. **Tests.** pgTAP at the games DB API seam. Playwright for the start level, category, leaderboard tabs and guest picker. Update the existing games and profile specs.
7. **Release.** Run the replay once per tenant, **only with Karl's go**.

## Open questions

None. The interview is complete.
