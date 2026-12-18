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
| Start index | The profile RG index. For women that is the women RG index, minus the **women gap** (measured once from members, admin-adjustable); their open index is not used, so playing open never lowers a woman's start (follow-up 2026-12-17). Without RG: **start level** = RG division start value (Basic 1000, Intermediate 1100, Advanced 1250, Contender 1400; none 1200), minus the women gap for women. |
| RG changes | **RG shift**: the Hub index moves by the same amount as the source RG index. A new source (first RG link, RG index removed, a changed start level or gender) triggers a full replay. |
| History | Replay all rated matches once on release (DB write only with Karl's go). Full replays stay: 46 s for 50k matches is fine. |
| Ranking category | **Open** or **Women**, self-chosen in the profile, preselected from gender. |
| Ranked | At least 5 rated matches, one in the last 180 days. Everyone else with a rated match is provisional; players without one are not listed. |
| Display | Rank within the category ("#2 of 4"). **Tiers** (Bronze … Diamond, 5 × 20%) switch on automatically at 10 or more ranked players. Computed live. |
| Progress | **Form arrow** only (rated matches of the last 30 days, and per match in the game history; RG shifts don't count). No points anywhere. |
| Hide switch | "Hide my rating" means "don't list me in others' ranking", positions and counts included (no gaps). I still see my place among the listed players and still count for balancing. |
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

1. **RG data stays as it is.** (The first build also fetched women's open index; dropped after the
   review, because women start from their women index.)
2. **Migration: schema.**
   - Players get: `hub_index` (replaces `ka_index` and `effective_rating_cached`), `start_level`, `ranking_category`.
   - Config: `k_new`, `k_established`, `new_player_matches`, `women_gap`. The blend weights, offsets and upset bonus are dropped.
3. **Migration: functions.**
   - start index
   - match rating (formula above)
   - full replay
   - triggers: RG shift, or replay on a new start source
   - one lock for all rating writes
   - ranking view per category: rank, tier when there are 10+ ranked players, form arrow, provisional flag, hide switch
   - deleting or correcting an older match replays everything; correcting the latest one is a quick undo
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

## Built (2026-12-17)

| Ranking, Open | Ranking, Women | Game history |
|---|---|---|
| ![ranking open](./01-ranking-open.png) | ![ranking women](./02-ranking-women.png) | ![game history](./03-game-history.png) |

| Match page | Profile: category and skill level |
|---|---|
| ![match page](./04-match-page.png) | ![profile settings](./05-profile-ranking-settings.png) |

Screenshots use the local demo seed plus a few extra matches (360 px).

### Where the build differs from or adds to the plan

- **The Hub index lives in its own table** (`games.hub_index`), without grants. Players reach it
  only through `games.ranking()` (rank, tier, form) and `games.hub_indexes()` (constellation
  rights or `games.admin`). The history keeps its point values, but players can only read the
  direction column.
- **Constellations take a number, not a level** (Karl, 2026-12-18, see below). Sign-up, profile,
  admin and the score-entry guest dialog keep the four RG divisions.
- **Match page:** the "Index" card is now "Wertung" with one arrow per player. The admin cards
  ("ELO anwenden" and the point breakdown) are gone: every result is applied by the trigger, and
  the numbers are hidden.
- **Admins:** `games.admin` changes a player's start level in the user editor and the women gap
  on the Playerzone admin page. A new women gap replays every match.
- **`elo_config`** had only the restrictive guest policy, so nobody could read or change it through
  the API. It now has a read policy and an update policy for `games.admin`.
- **Score entry:** the guest dialog asks for a skill level instead of an index, for everyone (the
  number field needed `games.create.guest-player.with_index`, which is now unused).

### Review fixes (2026-12-17, Karl's answers Q1–Q10)

- **Women start from their women index** minus the women gap; the open index fetch and the
  `rg_open_index` column are gone.
- **Hidden players** are left out of other players' positions and counts; a hidden player sees
  their place among the listed players.
- **Form arrow** counts rated matches only, not RG shifts.
- **Deleting or correcting an older match** replays everything (later matches were rated on its
  result). Correcting the latest match stays a quick undo. Deleting a match replays once per set.
- **Profile:** "#3 of 12" in the category plus tier, or "Provisional" with what is missing.
- **Start levels** are only readable by the player and `games.admin`.
- **The 5 rated matches for a rank** are a setting (`elo_config.ranked_matches`), used by the ranking and the app texts (Karl, 2026-12-18).
- **Names follow the glossary:** `games.hub_index`, `games.hub_indexes()`, `fetchHubIndexes`.
  The constellation roster keeps its `rating` field: it is the generator's input and is stored in
  sessions on the device.
- The unused match prediction function (`calculate_match_physics`) is dropped without
  replacement: the app never called it.

### Ranking access, constellation index and opponents (Karl, 2026-12-18)

- **Who sees the ranking:** the ranking page, ranks and tiers in the profile, the form arrows of
  games and the ranking category picker are only for `games.admin`, `constellations.use` and
  `event.create.constellations` (`games.can_see_ranking()`, enforced in `games.ranking()` and the
  `elo_history` policy). A tenant opens it to every player with `app_config` key `ranking_public`
  = `'true'` (no row = closed). RG data on profiles stays visible as before.
- **App config at sign-in:** all `app_config` rows load with the grants (one query), so screens
  that depend on them never wait. The items info text uses the same load.
- **Constellations index as a number:** every roster row has a number field (0 to 3000), prefilled
  with the Hub index, or 1200 without data. "Gast hinzufügen" asks for a number (1200, 950 for
  women until edited). For app users the number only changes this session's balancing; for a new
  guest it becomes their start index when the round is published (`games.players.start_hub_index`,
  only accepted from people with constellation rights, used as is without the women gap; RG index
  still wins over it).
- **"Gegner festlegen":** a rule next to "Feste Teams". The picked pairs play in the same match on
  opposite sides every round while it is on, never sit out unless there is no other way, and a
  player can only be in one fixed team or opponent pair.
| Index field per player + "Gegner festlegen" | Guest sheet with index |
| --- | --- |
| ![constellations](./06-constellations-index-opponents.png) | ![guest sheet](./07-guest-sheet-index.png) |

- **Cleanup:** unused old-rating functions (`trg_players_set_effective_cached`,
  `trg_on_elo_config_recompute`, `trg_recalc_match_elo`, `team_category`), `games.start_levels()`
  and its client code are gone.

## Release checklist

1. Merge, release to production (migration runs on both tenants).
2. Until the replay runs, every Hub index equals its start index and the old history stays as it is.
3. **With Karl's go, per tenant:** `select games.recompute_all_elo_from_scratch();` (a few seconds
   with today's data).
4. **Karl, Karlsruhe only:** `insert into public.app_config (key, value) values ('ranking_public', 'true');`
   to show the ranking to every player there. Munich stays closed (no row).

## Open questions

None. The interview is complete.
