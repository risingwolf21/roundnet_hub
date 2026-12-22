# Glossary

What the words in Roundnet Hub mean, for everyone who plans, builds or reviews it. **In the app** gives the German and English label on screen where it differs from the term used here. _Avoid_ lists words that mean the same thing but shouldn't be used.

Everything about player strength (Hub index, RG index, start level, ranking, tiers) is defined in [CONTEXT.md](CONTEXT.md) and only listed [below](#player-strength).

## Community and people

**Community**:
A roundnet community with its own app: own name, logo, colours, address and database. There are two, Karlsruhe and Munich. They share the code but no data.

**Tenant**:
The technical word for a community, used in code, configuration and deployment.

**User**:
Someone with an account in one community's app. An account in Karlsruhe is not an account in Munich.

**Player**:
Someone who appears in matches. Every user has a player; a player without an account is a guest player.

**Guest player**:
A player without an account, created so that a match can be recorded or a constellation drawn. Can later be merged into a user's player.
_In the app_: Gast, Gastspieler / Guest, Guest player

**Account merge**:
An admin joins a guest player with a user, so that the guest's matches belong to that user.

**Trainer**:
Someone who gives a training. For a single event, whoever answered "attend as trainer"; in general, whoever has the right to give that answer.
_In the app_: Trainer / Trainer, still Coach in some places. _Avoid_: coach

**Platform admin**:
Someone with admin rights for the whole community app, not just for one group.

## Groups and access

**Group**:
The unit everything is organised in: a club, a training group, a team. Events, challenges, announcements and the shop belong to groups, and a group brings its members features and permissions.

**Main group**:
A group without a parent. Leaving it also removes the user from all its subgroups.
_In the app_: Hauptgruppe / Main group. _Avoid_: root group

**Subgroup**:
A group inside another group. Full members of the parent group see the events of its subgroups that are not hidden but must join the subgroup to answer or comment. Trainers are the exception: they may take a training there without joining.
_In the app_: Untergruppe / Subgroup

**Member**:
Someone who belongs to a group. A **full member** is a normal member or a group admin; a **trial member** is only trying the group out. An open join request is not a membership. The app does not tell club members and external players apart.

**Group admin**:
A member who runs one group: accepts join requests, manages members, creates invite links.

**Join request**:
A user's request to enter a group that requires approval. A group admin accepts or declines it.
_In the app_: Beitrittsanfrage / Join request

**Group access**:
Who can find a group and how they get in. There are three kinds:

- **Open**: people see the group and join directly.
- **On request**: people see the group and request to join.
- **Hidden**: people outside neither see the group nor can join it. Group admins add new members.

Everyone sees a main group that is not hidden; only full members of the parent group see such a subgroup. Every group admin can change the setting.

_In the app_: Offen, Auf Anfrage, Versteckt / Open, On request, Hidden

**Feature**:
An area of the app that can be switched on, such as events, drinks or the shop. Without it, the area is locked or missing.

**Permission**:
The right to do one specific thing, such as creating announcements or publishing a lineup.
_In the app_: Berechtigung, Recht / Permission, Right. _Avoid_: role

**Grant**:
A feature or permission that someone has, either through a group or directly as a person. What a user can do is the sum of both.

**Grants manager**:
The admin screen where features and permissions are given to groups and users.

## Trials

**Trial**:
The time in which someone tries out a group before becoming a full member. It lasts at most 28 days, or until the trial trainings are used up. Afterwards the membership turns back into a join request for a group admin to decide.
_In the app_: Probezeit, Trial / Trial

**Trial member**:
Someone in a trial, with or without an account. Sees and joins only events that are open for trials.
_In the app_: Probenutzer, Probemitglied / Trial user, Trial member

**Trial training**:
An event that a trial member signs up for. Each sign-up uses one; declining, or the event being cancelled, gives it back.
_In the app_: Probetraining / Trial training

**Trial guest**:
A trial member who came through an invite link and has no account. Their access works on one device only, until they secure it with an e-mail address.
_In the app_: Gast / Guest

**Invite link**:
A link from a group admin that lets people start a trial without an account. It sets how many trial trainings each guest gets and can be limited in time and number of guests.

**Trial seats**:
The places at an event reserved for trial members, counted separately from the normal places. Without a limit there are unlimited trial seats.

## Events

**Event**:
Anything in a group's calendar that members answer: a training, a tournament, a party.
_In the app_: Event, Termin, Veranstaltung / Event

**Training**:
An event that needs a trainer. A Christmas party is an event but not a training. The admin analysis does not make this difference yet and counts every event.

**Series**:
A repeating event (weekly, every two weeks or monthly) that creates its occurrences by itself.
_In the app_: Serie, Eventreihe, Wiederkehrende Events / Series, Recurring events

**Occurrence**:
One event of a series. Edited on its own, it keeps those changes.
_In the app_: Termin / Event

**Meeting point**:
The time before the start at which people meet. It is a time, not a place.
_In the app_: Treffpunkt / Meeting point

**Cancelled event**:
An event that does not take place but stays visible. Not the same as a deleted event, and not the same as a person declining.
_In the app_: Abgesagt / Cancelled

**Needs a trainer**:
The setting that makes an event a training. On by default; switched off, the event is not listed under coaching.
_In the app_: Trainer benötigt / Needs a coach

**Coaching**:
The page where trainers see the coming trainings, who gives each one, and take one themselves.
_In the app_: Trainereinsätze / Coaching

**Chat**:
The comments on an event.
_In the app_: Chat, Kommentare / Chat, Comments

## Answers

**Answer**:
What a person says to an event: attending, attending as trainer, attending as trial, or declined. One per person and event.

**Attending**:
Coming as a player and holding a place.
_In the app_: Zugesagt, Dabei / Attending

**Declined**:
Not coming.
_In the app_: Abgesagt, Nicht dabei / Declined, Can't make it

**Answer window**:
The time in which people can answer: from the opening of registration, if one is set, until the answer deadline or the start of the event.

**Answer deadline**:
The end of the answer window. After it, people can only request to attend.
_In the app_: Antwortfrist, Anmeldedeadline / Answer deadline, Registration deadline

**Attendance request**:
The wish to attend after the answer deadline has passed. The organisers accept or decline it. Not the same as a join request, which is for a group.
_In the app_: Angefragt / Requested

**Waiting list**:
The queue for a full event. When a place frees up, the first in line moves up automatically. Trial members queue separately for trial seats. An organiser can accept someone from the list even if that exceeds the limit.
_In the app_: Warteliste / Waiting list

## Items and bring list

**Item**:
A lasting thing the community owns and passes around, such as a hall key, a net bag or a first-aid kit.
_In the app_: Gegenstand / Item. _Avoid_: key (a key is just one kind of item)

**Holder**:
The person who has an item right now.
_In the app_: Halter / Holder

**Handover**:
Passing an item from one holder to the next.
_In the app_: Übergabe / Handover

**Needed items**:
The items an event depends on. One of them is enough, for example any one of four keys to the same hall. The need is covered once a holder is attending.
_In the app_: Benötigte Gegenstände / Needed items

**Bring list**:
What people should bring to one event, such as cakes or balls, each with an amount. Has nothing to do with items.
_In the app_: Mitbringen / Bring

**Pledge**:
A person's promise to bring a certain amount of something on the bring list.

## Matches

**Match**:
Two teams of two players against each other, made up of sets. A match can exist before it has a score.
_In the app_: Spiel / Match, still Game in some places. _Avoid_: game

**Set**:
One scored part of a match. The team that wins more sets wins the match; with equal sets it is a draw.
_In the app_: Satz / Set

**Spezi point**:
A fun point. When the server's second serve is a fault but still playable, the rally is played anyway, and whoever wins it gets a Spezi point. It changes neither the result of the match nor the Hub index.
_In the app_: Spezi-Punkte / Spezi points

**Spezi**:
The drink that the opponents have to buy for a team with three Spezi points in one match.

**Shared record**:
A user's wins, draws and losses in the rated matches they played with or against another player, shown on that player's profile.
_In the app_: Deine Spiele mit … / Your matches with …

## Constellations

**Constellation**:
Who plays with whom and against whom in a round, drawn by the app so that the teams are balanced. Made for an event or on the separate constellations page.
_In the app_: Konstellation / Constellation; "Teams" in the tab bar

**Round**:
One set of matches played at the same time. Players who don't fit in sit out.
_In the app_: Runde / Round

**Net**:
The place where one match of a round is played. The number of nets can be limited.
_In the app_: Netz / Net. _Avoid_: court

**Sitting out**:
Not playing in a round. Whoever sat out plays in the next one, unless that rule is switched off.
_In the app_: Pausieren / Sitting out

**Homogeneous / mixed level**:
Homogeneous puts players of similar strength into the same match. Mixed combines all levels in a match and still balances the two teams. Not to be confused with a mixed team, which is one man and one woman.
_In the app_: Homogen, Gemischt / Homogeneous, Mixed

**Fixed team**:
Two players who always play together while the rule is on.
_In the app_: Feste Teams / Fixed teams

**Saved and published round**:
On the constellations page, a saved round exists only on that device; publishing it creates the matches for everyone. In an event there is no such step: saving creates the matches at once.

## Player strength

Defined in [CONTEXT.md](CONTEXT.md): RG index, women gap, last RG index, Hub index, start index, start level, RG shift, rated match, ranked player, tier, form arrow, set share, team index, ranking access, opponent pair, ranking category.

## Roundnet Germany and Bundesliga

**Roundnet Germany (RG)**:
The German roundnet association, which runs official tournaments and the Bundesliga.

**Playerzone**:
Roundnet Germany's website with player profiles, rankings and Bundesliga results. The app reads from it and never writes to it.

**RG ID**:
A player's number at Roundnet Germany. It links a user to their Playerzone profile.

**Pro**:
A status Roundnet Germany gives a player, shown as a badge in the app.

**RGX**:
Another name for the RG index, used in the Bundesliga planner. A board's **combined RGX** is the sum of its two players' RG indexes.

**Bundesliga**:
Roundnet Germany's league. It has seasons, several leagues per season, and teams in each league.

**Match day**:
A date on which a few teams, usually three, all play each other.
_In the app_: Spieltag / Match day

**Encounter**:
One team against another on a match day, decided over five boards.

**Board**:
One of the five matches of an encounter: Open 1, Open 2, Women, Mixed 1, Mixed 2. In Open and Mixed, board 1 must have at least the combined RGX of board 2.

**Block**:
The boards of an encounter that are played at the same time: block A is Open and Women, block B is Mixed. A player plays at most one board per block.

**Squad**:
All players of a Bundesliga team; for a match day, those who are present.
_In the app_: Kader / Squad, Roster

**Lineup**:
Which player plays on which board on a match day. It stays a draft on the captain's device until it is published for the team.
_In the app_: Aufstellung / Lineup

**External player**:
A player who is not a member of the club they play for. In the 1. Bundesliga at least 70 % of the different players used in an encounter must be club members.
_In the app_: Extern / External

**Legionnaire**:
A player with neither main residence in Germany nor German citizenship. In the 1. and 2. Bundesliga at most 30 % of the different players used in an encounter may be legionnaires.
_In the app_: Legionär / Legionnaire

**Captain**:
A player with the right to publish their own team's lineup.

## Announcements, notifications and challenges

**Announcement**:
A message to one or more groups that sends a push, with optional images, reactions and comments.
_In the app_: Ankündigung, News / Announcement, News

**Read status**:
Who has opened an announcement. Only its author and the admins of its groups see it.

**Notification**:
A message from the app about something that concerns the user. It appears in the inbox and, if push is on, also on the device.
_In the app_: Benachrichtigung, Mitteilung / Notification, Inbox

**Push**:
A notification shown by the phone or computer itself. Switched on per device.

**Topic**:
A kind of notification, such as "event cancelled", that a user can switch off in their profile. Switched off, it reaches neither the inbox nor the device.

**Challenge**:
A competition within a group in which people collect points, usually over a set period, with a leaderboard. In an **automatic** challenge the app enters the points.
_In the app_: Challenge, Herausforderung / Challenge

## Drinks and tournament costs

**Drink booking**:
A drink that a user logged for themselves and has to pay for later.

**Payment**:
What a user owes for their drinks. They pay outside the app, and an admin confirms it.

**Voucher**:
A number of free drinks given to a user.
_In the app_: Gutschein / Voucher

**Tournament costs**:
A user's own list of what they spent on tournaments, such as entry fees or travel.
_In the app_: Turnierkosten / Tournament costs

## Shop

**Shop item**:
Something a group sells, such as a jersey. Different from an item, which the community owns and hands around.
_In the app_: Artikel / Item

**Variant**:
A version of a shop item, for example by size and colour. Can have its own price.

**Stock item**:
A shop item that is already there and can be ordered at any time while pieces are left.

**Group order**:
A shared order with a deadline: members order until then, the goods are bought afterwards. It goes from draft to open to closed to arrived.
_In the app_: Sammelbestellung / Group order. _Avoid_: round (in this app, a round belongs to a constellation)

**Custom field**:
Extra information a buyer enters per piece, such as the name on a jersey.
_In the app_: Eigene Felder / Custom fields

**Shop manager**:
A group admin or someone with the right to manage the shop. Marks orders as paid and handed out; the payment itself happens outside the app.

## Releases

**master**:
The branch where finished work is collected. Merged there does not mean users have it.

**production**:
The branch that is live in both communities.

**Release**:
Merging master into production, which updates both communities at once.

**Replay**:
Recalculating every player's Hub index from their first match, for example after the formula changes.

**Change log**:
The admin screen that shows who changed what in the last 30 days.
_In the app_: Änderungsprotokoll / Change log
