# Merge simultaneous events

Status: planned 2026-12-10, **not built yet**. Waiting for Karl's pick between
the two approaches below and answers to the open questions at the end.

## The problem

Munich trains in parallel groups. On Tuesdays at 20:00 there are three events,
one per subgroup (`Gruppe 1 26-27`, `Gruppe 2 26-27`, `Gruppe 3 26-27`), and
on Thursdays two (`ACP Training 26-27`, `BI Training 26-27`). When too few
people come, the groups train together in one hall. Today an admin has to tell
everyone outside the app, and the app still shows each event in its old hall.

What the data shows (Munich, read only, last four Tuesdays):

| Tuesday | Gruppe 1      | Gruppe 2      | Gruppe 3 |
| ------- | ------------- | ------------- | -------- |
| 24.11.  | 1 + 2 trainers | 0            | 0        |
| 01.12.  | 5             | 0             | 0        |
| 08.12.  | 1 + 1 trainer | 1 + 2 trainers | 0       |

So merging would be a weekly action, not a rare one. Three more facts that
shape the design:

- **Each event belongs to a different subgroup.** Gruppe 3 has 3 members,
  Gruppe 1 has 21. A Gruppe 3 player is usually not in Gruppe 1, so today they
  can see Gruppe 1's event (view only, through the parent group) but cannot
  answer it or write in its chat.
- **All three Tuesday events have the same place** (`Morawitzkystraße 6`), and
  ACP and BI share `Ridlerstraße 26`. The app does not know about halls inside a
  building. "Go to the other hall" can't be expressed by changing the place
  alone.
- **Changing an event's place already sends a push** today
  (`_trg_event_updated_to_notify`: "Der Ort des Events hat sich geändert."),
  but only to `Attending`, not to trainers, trial players or the waiting list,
  and the text doesn't say where to go.

## Two ways to do it

### A. Real merge: one event survives

The admin picks a target event. Everyone who answered the other events is moved
into it with the same answer; the other events are cancelled and show "Moved
to Gruppe 1".

- One attendance list, one chat, one constellation for the evening.
- Needs a new membership rule: players of the source groups must be able to see,
  answer and chat in the target event, although they are not in its group
  (similar to the coach rule `is_coach_of_event`, PR 152).
- Limits and waiting lists have to be recalculated: 15 + 12 attendees into an
  event with a limit of 20 puts 7 people on the waiting list, or the limit has
  to be raised.
- Undo is hard: after the merge people change answers, write comments and get
  promoted from the waiting list in the target event, and none of that maps back
  cleanly to the old events.
- Comments, bring-items, matches and the calendar feed entry of the cancelled
  events stay behind.

### B. Train together: events stay, get linked (recommended)

The admin picks the events and the event everyone goes to (the "host"). Every
event keeps its answers, limit, waiting list, trainers and chat. The other
events get the host's place and a shared note such as "Halle 1", and all events
get a link to each other. Each affected person gets one push.

- No membership or RLS changes: a Gruppe 3 player keeps answering the Gruppe 3
  event.
- Limits and waiting lists don't change. The event page shows the combined count
  ("14 zusammen, davon 3 aus Gruppe 3").
- The calendar feed shows the new place by itself, because the place column
  changes.
- Undo is simple and exact: the old place of each event is stored and put back.
- Constellations use everyone who comes (see "Constellations" below), so the
  evening has one set of rounds even though the events stay separate.
- Weaker for one thing: the chat stays per event. The combined attendance list
  on the event page covers the "who is there" question.

**Recommendation: B.** It solves what Karl described ("everyone gets a
notification that the location changed and they all get to the new hall")
without touching attendance rules, and it is easy to undo when more people
answer later. A can still come later on top of B's link table if one chat for the evening
turns out to matter.

The rest of this plan describes B.

## Decisions to confirm (B)

| Topic                    | Proposal                                                                                                                                         |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| Which events can merge   | Not started, not cancelled, same day, times overlapping. The dialog lists these candidates; nothing else is offered                              |
| Where everyone goes      | The host event's place, plus an optional free-text note ("Halle 1", "Eingang Geroltstraße"), because halls in one building aren't places in the app |
| Answers                  | Unchanged. Nobody is moved, declined or put on a waiting list                                                                                    |
| Limits and waiting lists | Unchanged per event. The page shows the combined count; a full event still fills from its own waiting list                                       |
| Trainers                 | Unchanged per event. The host's page lists trainers of all linked events, so a group without a trainer can see who coaches tonight              |
| New answers afterwards   | Go to the person's own event, which already shows the banner and the new place                                                                   |
| Who may merge            | `event.edit` and full member of the group of **every** event in the merge, the same rule as editing each event today (see open question 4)      |
| Undo                     | "Zusammenlegung aufheben" puts back every event's old place and removes the note and links; optional push                                       |
| Later merges             | An event can be in one merge at a time. Adding a fourth event means undo and merge again (v1)                                                    |

## Push notifications

Push rule (Karl, 2026-12-10): automatic pushes are fine when they carry news
people need, as long as the volume never feels like too much, so nobody turns
notifications off. A merge is exactly such news: people need it to find the
right hall, and it replaces the message that today goes out through WhatsApp
or not at all. To keep it from feeling like spam:

- **Who gets it:** people with `Attending`, `AttendingAsTrainer`,
  `AttendingAsTrial` and the waiting list (`Waiting`, `WaitingAsTrial`) of the
  events whose place or note changed. Not people who declined or never
  answered. Attendees of the host event get no push when only the place of the
  other events changes and the note is empty; with a note (another hall), they
  get it too.
- **One push per person per merge.** The existing place-change trigger is
  skipped for the merge (a transaction-local setting the trigger checks), so
  nobody gets "Der Ort hat sich geändert" plus the merge push.
- **A switch in the dialog**, "Teilnehmende benachrichtigen", on by default,
  for admins who already told everyone.
- **Text:** title "MRC: Wintertraining 26-27 Gruppe 3 · Di. 15.12.", body
  "Heute zusammen mit Gruppe 1: Morawitzkystraße 6, Halle 1". English text via
  the existing `p_body_en`.
- **New topic `event.merged`**, so it can be muted in the profile like other
  event topics, but it is on by default.
- **Undo** sends "Zusammenlegung aufgehoben: wieder Morawitzkystraße 6" to the
  same people, also behind a switch (on by default).

Side finding: today's place-change push skips trainers and the waiting list.
That looks like an oversight; fixing it is a one-line change but outside this
feature, so it is only listed as an open question.

## Constellations (Karl, 2026-12-10)

The constellation dialog of a merged event works with everyone who comes:

- **Players:** `Attending` of all linked events (today the dialog takes only
  its own event's `Attending`; trainers stay out as today). The subtitle shows
  where they come from: "14 Spieler · Gruppe 1: 11, Gruppe 3: 3".
- **One set of rounds per evening:** the saved matches go onto the host event,
  whichever linked event the dialog was opened from. So the rounds and the
  sit-out rotation (rebuilt from the saved matches) are the same for everyone,
  and two trainers in different events don't build parallel rounds.
- **Matches tab:** the linked events show the host's matches too, so a Gruppe 3
  player finds tonight's games on their own event page.
- **Who may open it:** unchanged, `event.create.constellations` and member of
  the event the dialog is opened from, with constellations switched on for the
  host event.
- **No RLS change for the players list:** parent-group members can already read
  the attendance of subgroup events (`attendance_select` uses
  `is_parent_member_of_event`). Saving matches with the host's event id also
  works as is: `add_match_with_sets` checks the right, not the event's group.
- **After undo:** matches already saved stay on the host event.

Mockup screen 3 gets a "Konstellationen erstellen · 8 Spieler aus 2 Gruppen"
button below the combined list.

## Data model

Two small tables in `public`, no changes to `events` columns or attendance.

| Table                | Columns                                                                                               | Notes                                                                       |
| -------------------- | ----------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| `event_merges`       | `id`, `host_event` (fk `events`, cascade), `note` (text, nullable), `created_by`, `created_at`         | One row per merge                                                           |
| `event_merge_events` | `merge` (fk, cascade), `event` (fk `events`, cascade, **unique**), `old_place` (text, like `events.place`) | Unique `event` = one merge per event. The host is a row too, with its own place |

RLS: select for everyone who may see one of the events (`is_member_of_event`
or the view-only subgroup rule), so the banner works for everyone. No insert,
update or delete policies; writes only through two `security definer` RPCs:

- `merge_events(p_host uuid, p_events uuid[], p_note text, p_notify boolean)`:
  checks the rules above, locks the events, stores the old places, sets the
  host's place on the others, skips the place trigger, sends the pushes through
  a new `notifications.notify_event_merged`, returns the merge id.
- `unmerge_events(p_merge uuid, p_notify boolean)`: same permission check, puts
  the old places back, deletes the merge, optional push.

Deleting an event in a merge removes its row (cascade); deleting the host
removes the whole merge, and the others keep the host's place (shown in the
plan's open questions).

`events_user_view` gets a `merge` column (merge id, host id, note) so the list
and page need no extra query. The audit log picks the two tables up by
itself.

## Screens

Mockup: [`mockup.html`](mockup.html). Screenshots at 360 px:

![merge flow](merge-flow.png)

1. **Event page menu (admin):** new entry "Events zusammenlegen" under
   "Bearbeiten", only with `event.edit`, only when there are candidates.
2. **Merge dialog** (full-screen, topic cards):
   - "Events": candidate events with checkboxes, each with its group colour and
     counts ("5 dabei · 1 Trainer"). The current event is preselected.
   - "Wohin gehen alle?": radio list of the chosen events; default is the one
     with the most attendees. Shows its place.
   - "Hinweis" (optional switch): free text, e.g. "Halle 1".
   - "Benachrichtigen" switch with the result: "12 Personen bekommen eine
     Push-Nachricht".
   - Footer: "3 Events zusammenlegen".
3. **Event page after merging:** an info banner under the hero card: "Heute
   zusammen mit Gruppe 1 und Gruppe 3 · Morawitzkystraße 6, Halle 1" with links
   to the other events. The attendance tab gets a "Alle zusammen" section with
   everyone from the linked events, grouped by event. Admins see "Zusammenlegung
   aufheben" in the menu (confirm dialog with the push switch).
4. **Event list:** the hint line shows "Zusammen mit Gruppe 1" with a link icon,
   so people see it without opening the event.

## Build order and tests

One PR after the plan is agreed:

1. Migration: two tables, RLS, RPCs, `notify_event_merged`, trigger skip,
   `events_user_view` column, `event.merged` topic.
   pgTAP: permission checks, candidates rule (different day, started, cancelled,
   already merged), place set and restored, push recipients (states, actor,
   host without note), no double push from the place trigger.
2. Repository + TanStack hooks, merge dialog, banner, combined attendance,
   list hint, undo, combined constellations (players from all linked events,
   matches saved on the host, shown in every linked event's Matches tab),
   de/en texts.
   Vitest: candidate filter and default host.
3. Playwright `event-merge.spec.ts` (`flow('events.merge')`, new
   `coverage-manifest.json` entry): admin merges two events, a player of the
   other group sees the banner and new place, undo restores it; one `@mobile`
   test for the dialog at phone width. Before the merge I check existing
   event-page specs for text collisions ("zusammen", menu entries).

## Not in v1

- Merging automatically below a number of attendees. There is an old,
  switched-off "event transformation" feature (`event_transformations`,
  trigger `attending_lt`) that aimed at this. Not needed for the
  manual case; can come later.
- One shared chat for merged events (that is approach A).
- Merging events of different times or days ("move to Wednesday").

## Open questions for Karl

1. **A or B?** Recommendation B (events stay, get linked).
2. **Halls:** is a free-text note per merge enough ("Halle 1"), or should events
   get a permanent "Halle / Raum" field, so the normal Tuesday events already
   say which hall?
3. **Push recipients:** include the waiting list? Push the host event's
   attendees when only the note says something new?
4. **Who may merge:** `event.edit` plus membership in every involved subgroup
   (today's edit rule), or is `event.edit` plus membership in the parent group
   enough? In Munich, are the people who would merge members of all training
   subgroups?
5. **Host deleted:** keep the others at the host's place (proposal) or put their
   old place back?
6. **Side fix:** should today's place-change push also reach trainers and the
   waiting list? (Separate small PR.)
