# The Hub index is hidden; players see only their place within their ranking category

Supersedes ADR 0001's "shown as Index" part. One Hub index on the open RG scale stays, updated by every rated match (mixed included) with plain Elo and no gender handicap, because the number's job is to predict results and balance teams. Since women on average land lower on one shared scale, showing the raw number would demotivate; instead players see only their rank (and, once categories are large enough, a tier) within a self-chosen ranking category. Women's starting values come from their women RG index minus a measured women gap, because Roundnet Germany's women index is a separate, non-comparable pool (e.g. 2136 women vs 1441 open for the same player). Their open RG index is deliberately not used: it is often far lower because they rarely play open, and using it would punish women for playing open tournaments.

## Considered options

- Visible index with two Hub indexes for women, mirroring RG: accurate, but still shows women lower numbers in open play and doubles the state to keep consistent.
- Fixed gender handicap in the expected-score formula: breaks predictions and makes points drift systematically in mixed games.
- Z-scores for display: unstable with small, skewed groups; ranks/percentiles instead.
