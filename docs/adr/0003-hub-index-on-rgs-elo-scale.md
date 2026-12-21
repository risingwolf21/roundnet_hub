# The Hub index uses Roundnet Germany's Elo scale and keeps a reset RG index

Refines ADR 0002. Checked on 2026-12-21 against 23,159 RG matches of 155 players from all divisions, 897 Bundesliga matches and a simulation, because the Hub's own matches are too few. The Hub index now expects results on RG's scale (275 on the team average, before 400), counts players with an RG index at K 20 from their first match, keeps the last RG index when RG resets it after 18 months without a tournament (before, the player fell to 1200), and lowers women by a gap that grows with their women index (250 at 1350, 40 per 100 points). Players without a tournament can start as Beginner at 800, which is an estimate, not a measurement.

## Considered options

- Bonus for Pro players: the RG index does understate the distance between Basic and Pro by 150 to 220 points, but almost evenly along the scale, so teams with the same average stay balanced.
- Taking over only half of an RG change, ignoring RG's inactivity deduction, or weighting the weaker partner 60/40: the matches showed no support for any of them.
- Counting points inside sets: helps a little with single-set matches; left for later.
