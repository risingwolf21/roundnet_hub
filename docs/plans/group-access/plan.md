# Group access: one setting instead of three fields

## Goal

A group has exactly one of three kinds of access:

| Setting                     | Who sees it                                                  | How to get in                         |
| --------------------------- | ------------------------------------------------------------ | ------------------------------------- |
| **Offen** (`open`)          | everyone (main group) / members of the main group (subgroup) | join directly                         |
| **Auf Anfrage** (`request`) | same as above                                                | send a request, a group admin accepts |
| **Versteckt** (`hidden`)    | members, platform admins                                     | a group admin adds people             |

"See but not join" is left out (Karl, 2026-12-22).

![Form](form.png) ![List](list.png)

## Is every field needed? No

`event_group` has three booleans, so 8 combinations for 3 meanings:

| Field                  | What it does today                                                          | Problem                                                                           |
| ---------------------- | --------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| `visible`              | shows a main group in the list; for a subgroup only shows its events        | no switch in the app                                                              |
| `is_public`            | shows a subgroup in the list; for a main group only allows joining directly | same word, two meanings; the switch says "visible" but does not hide a main group |
| `need_request_to_join` | request instead of direct join                                              | meaningless when the group is hidden                                              |

What goes wrong because of that (found by reading the code and policies):

1. A main group with "public" off and approval off shows "Beitreten", but the database rejects it.
2. Switching "public" off does not hide a main group.
3. The database accepts a join request for **any** group id, also a hidden one. The app offers no button for this to
   normal users, but the rule belongs in the database.
4. Platform admins see a join button on hidden groups.

## Proposal

Replace the three columns with one, `access group_access not null default 'request'` (enum `open | request | hidden`).

No live group changes its behaviour (checked read-only on 2026-12-22): all 19 groups need approval. In Karlsruhe 5 are
visible and become `request`, 4 are hidden and become `hidden`; in Munich 8 and 2.

Considered and rejected: keeping two booleans (`is_public`, `need_request_to_join`) and dropping only `visible`. It is a
smaller migration, but "hidden, approval off" stays possible and every reader still has to combine two fields.

## Steps

1. **Database** (one migration): add and fill `access`, drop the three columns. Update the readers: `groups_select`,
   `gum_insert`, `my_event_group_ids`, `is_parent_member_of_group`, `event_access_info`, `event_groups_view`,
   `create_group_with_user`. `is_group_public_joinable` becomes one check for both cases: join only `open`, request only
   `request`. → verify: pgTAP matrix of 3 settings × main group/subgroup × outsider/parent member/member/platform admin,
   for see, join and request.
2. **Form**: the three choices replace both switches; the form gets topic cards and inline errors instead of toasts, as
   in `docs/DESIGN_PHILOSOPHY.md`. The note about events shows only for subgroups. → verify: unit test + Playwright.
3. **List, group page, group picker**: one "Versteckt" badge instead of "Versteckt" and "Privat"; no join button on
   hidden groups. → verify: Playwright, group list as normal user and platform admin.
4. **Clean-up in the code this touches**:
   - One shared join button; today the list and the group page each have a copy.
   - Remove the client-side visibility filter in the list; the database already decides this.
   - Remove the optimistic updates that write `group.users`: no screen reads that list, members come from their own
     query. This also saves one request per opened group.
5. **Tests and types**: regenerate types; about 70 test and seed files set the old fields and move to `access`.

The old columns disappear with the release, so an app that has not updated yet can show errors until it reloads
(accepted, see CLAUDE.md §10).

## Open question

**Who may hide a group?** Today the app shows "public" only to people with `groups.manage.admin`, but shows the approval
switch to every group admin. The database lets every group admin change both.
Recommendation: every group admin may choose all three, which matches the database and keeps the form the same for all.
