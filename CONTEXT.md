# Roundnet Hub

App for roundnet communities (one tenant per community: Karlsruhe, Munich) to organise trainings, games and club life.

## Player strength

**RG index**:
A player's official strength from Roundnet Germany's Playerzone, fetched via their RG ID. Read-only for the app; it changes only through official tournaments. Women have two: a **women RG index** (women and mixed tournaments) and, once they played open tournaments, an **open RG index**; the two are not comparable.
_Avoid_: RG rating, Playerzone index

**Women gap**:
The typical difference between a woman's women RG index and her open RG index, measured once from the community's members and adjustable by an admin. It grows with the women RG index: the admin sets it for an index of 1350, and it is 40 larger or smaller per 100 points above or below, never below 0.

**Last RG index**:
The RG index a player had before Roundnet Germany reset it (after 18 months without a tournament). It keeps counting as their RG index for the Hub index until a new one appears.
_Avoid_: old index, expired index

**Hub index**:
The single hidden number the app uses for a player's strength, on the open RG scale for everyone. Moved by every rated match (on Roundnet Germany's Elo scale; newcomers without an RG index move twice as fast in their first 10 matches), mixed ones included; used for balancing teams and for ranking. Players never see the number itself. The people who build constellations see and can override it there for one session.
_Avoid_: KA index, internal index, effective rating, Elo

**Start index**:
The Hub index a player has before their first rated match: the RG index on their Playerzone profile or, after a reset, their last RG index (for a woman her women RG index, minus the women gap; her open RG index is never used); without an RG index, the number typed in for a new guest in constellations, or else the value of their start level.
_Avoid_: seed, initial rating

**Start level**:
Beginner (no tournament yet) or one of Roundnet Germany's divisions (Basic, Intermediate, Advanced, Contender), picked by the player or an admin, that gives a player or guest without an RG index their start index (RG's start value for that division, our own estimate of 800 for Beginner, minus the women gap for women). Without a pick: RG's "no division" value.
_Avoid_: start rating, manual index

**RG shift**:
When the RG index a player's start index comes from changes, their Hub index moves with it (for a woman a little less, because the women gap moves too), so official results count and app results are kept.

**Rated match**:
A match whose result changes the Hub index of its four players. Unrated matches are stored but don't change anyone's index.

**Ranked player**:
A player with at least 5 rated matches in the app, one of them in the last 180 days. Everyone else is **provisional**: listed below the ranking, not ranked in it.
_Avoid_: active player

**Tier**:
One of five equal slices (Bronze, Silver, Gold, Platinum, Diamond) of the ranked players in a ranking category, by Hub index. Only shown once the category has at least 10 ranked players.
_Avoid_: level, division, league

**Form arrow**:
Up, flat or down: the direction of a player's Hub index over the last 30 days (or for a single match), shown instead of any number.
_Avoid_: trend points

**Set share**:
A match's result for a team: sets won divided by sets played (2:0 = 1, 2:1 = 0.67, 1:1 = 0.5). Points inside a set don't count.
_Avoid_: outcome, score margin

**Team index**:
The average Hub index of a team's two players. No gender handicap: differences in level show up in the Hub index itself.
_Avoid_: gender offset, handicap

**Ranking access**:
Who sees ranks, tiers and form arrows at all: game admins and the people who build constellations, or every player when the community opens the ranking.
_Avoid_: leaderboard permission

**Opponent pair**:
Two players a constellation builder sets to play against each other: same match, opposite sides, every round while the rule is on.
_Avoid_: rivals, fixed opponents

**Ranking category**:
The list a player is ranked within: Open or Women. Each player picks one in their profile (preselected from gender: women → Women, everyone else → Open). Shown as rank within the category; tiers switch on once a category has at least 10 ranked players.
_Avoid_: group (that means training groups in this app), leaderboard group, division
