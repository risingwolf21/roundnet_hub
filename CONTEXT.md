# Roundnet Hub

App for roundnet communities (one tenant per community: Karlsruhe, Munich) to organise trainings, games and club life.

## Player strength

**RG index**:
A player's official strength from Roundnet Germany's Playerzone, fetched via their RG ID. Read-only for the app; it changes only through official tournaments. Women have two: a **women RG index** (women and mixed tournaments) and, once they played open tournaments, an **open RG index**; the two are not comparable.
_Avoid_: RG rating, Playerzone index

**Women gap**:
The typical difference between a woman's women RG index and her open RG index, measured once from the community's members and adjustable by an admin.

**Hub index**:
The single hidden number the app uses for a player's strength, on the open RG scale for everyone. Moved by every rated match, mixed ones included; used for balancing teams and for ranking. Players never see the number itself, only their rank (and later tier) within their ranking category.
_Avoid_: KA index, internal index, effective rating, Elo

**Start index**:
The Hub index a player has before their first rated match: their open RG index; for a woman without one, her women RG index minus the women gap; without any RG index, the value of their start level.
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
The average Hub index of a team's two players. No gender handicap: differences in level show up in the Hub index itself.
_Avoid_: gender offset, handicap

**Ranking category**:
The list a player is ranked within: Open or Women. Each player picks one in their profile (preselected from gender: women → Women, everyone else → Open). Shown as rank within the category; tiers switch on once a category has at least 10 ranked players.
_Avoid_: group (that means training groups in this app), leaderboard group, division
