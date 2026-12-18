---
status: superseded by ADR-0002
---

# One Hub index on the RG scale, seeded from the RG index

Until 2026-12 the app kept three numbers per player: the RG index, an internal index (KA) starting at 1000, and a cached "effective" blend of both whose KA share grew with games played. Because the RG scale (~800-1900, median ~1200) and KA (around 1000) didn't match, playing more games dragged strong players down, and the cached blend went stale whenever the RG index changed. We replaced this with one Hub index on the RG scale: it starts at the RG index (or a start level for players without one), moves by normal Elo on rated app matches, and moves by the same amount as the RG index when that changes (RG shift). Balancing wins over leaderboard fairness when the two conflict.

## Considered options

- Keep the blend, but start KA at the RG index instead of 1000: still two numbers and a weight that is hard to explain.
- RG index always wins when present, app index only for players without RG: app results would never count for RG players.
