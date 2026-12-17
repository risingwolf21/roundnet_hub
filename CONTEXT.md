# Roundnet Hub

App for roundnet communities (one tenant per community: Karlsruhe, Munich) to organise trainings, games and club life.

## Player strength

**RG index**:
A player's official strength from Roundnet Germany's Playerzone, fetched via their RG ID. Read-only for the app; it changes only through official tournaments.
_Avoid_: RG rating, Playerzone index

**Hub index**:
The single number the app uses for a player's strength, on the same scale as the RG index. Moved by rated matches in the app; used for balancing teams and for the leaderboard. Shown to players simply as "Index".
_Avoid_: KA index, internal index, effective rating, Elo

**Start index**:
The Hub index a player has before their first rated match: their RG index if they have one, otherwise the value of their start level.
_Avoid_: seed, initial rating

**Start level**:
A coarse strength (beginner, intermediate, advanced) picked by the player or an admin that gives a player or guest without an RG index their start index. Falls back to the community median when nobody picked one.
_Avoid_: start rating, manual index

**RG shift**:
When a player's RG index changes, their Hub index moves by the same amount, so official results count and app results are kept.

**Rated match**:
A match whose result changes the Hub index of its four players. Unrated matches are stored but don't change anyone's index.

**Provisional player**:
A player with fewer than 5 rated matches in the app. Listed below the ranked leaderboard, not ranked in it.

**Set share**:
A match's result for a team: sets won divided by sets played (2:0 = 1, 2:1 = 0.67, 1:1 = 0.5). Points inside a set don't count.
_Avoid_: outcome, score margin

**Team index**:
The average Hub index of a team's two players, plus the tenant's gender offset where one is set.
