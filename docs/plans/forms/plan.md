# Forms feature plan

Status: planned and designed 2026-11-28, **not built yet**. Waiting for Karl's go
and answers to the open questions at the end.

Forms (like Google Forms) let people with a new right build a questionnaire for
one group. Members answer it in the app, and the creator and the group's admins
see the results.

## Decisions so far

| Topic              | Decision                                                                                                                 |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------ |
| Who creates        | New permission `forms.create`, handed out in the rights manager to managers and group admins                             |
| Who answers        | Members of the form's group (role user or admin)                                                                         |
| Who sees results   | The creator and the admins of that group                                                                                 |
| Question types     | Short text, long text, single choice, multiple choice, scale 1–5, number, date, place; each with a required switch       |
| Deadline           | Optional; the creator can also close the form by hand                                                                    |
| Changing an answer | Allowed until the deadline, for named and anonymous forms                                                                |
| Anonymous forms    | The person is stored but never returned to anyone in the app, not even the creator or group admins; the switch locks after the first answer |
| Telling people     | No push; open forms show in the sidebar badge, on the home page and on the group page                                    |

## Permissions and who sees what

The permission decides who may create; the group decides who answers and who
manages. This reuses what events already do: `authorize('forms.create')` for
the right, `group_user_mapping.role` for membership and group admin. The unused
user fields `role` and `verified` stay out of it.

| Action                     | Who may do it                                                                               |
| -------------------------- | ------------------------------------------------------------------------------------------- |
| See the Forms page         | Everyone in a group with the new `forms` feature (gated with `Has feat="forms"`, like events) |
| Create a form              | `forms.create` and full member of the chosen group (same picker rule as events: `fullMemberOnly`) |
| See and answer a form      | Members and admins of the form's group                                                      |
| Edit, close, delete a form | Its creator and the admins of its group                                                     |
| See results                | Its creator and the admins of its group                                                     |
| See own answer             | The person who answered                                                                     |

A new `forms` feature row and a `forms.create` permission row (with a German
description for the rights manager) come in the migration. Karl turns the
feature on per group, so Munich gets forms only when he wants.

## Data model

Four tables in `public`, one new enum. Answers live as one `jsonb` object per
response, keyed by question id, which keeps the schema small and is enough for
the summaries.

| Table              | Columns                                                                                                        | Notes                                                                                                   |
| ------------------ | -------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| `forms`            | `id`, `group` (fk `event_group`, cascade), `created_by`, `title`, `description`, `anonymous`, `deadline`, `closed_at`, `created_at` | `anonymous` can't change once a submission exists (trigger)                                             |
| `form_questions`   | `id`, `form` (cascade), `position`, `type` (enum), `title`, `help`, `required`, `settings` jsonb               | `settings`: choice options with stable ids, number min/max                                              |
| `form_responses`   | `id`, `form` (cascade), `user` (always set), `answers` jsonb, `updated_at`                                     | `user` is always set, so people can edit. App users have no read grant on that column; only the RPCs use it. Anonymous rows show no timestamp to managers |
| `form_submissions` | `form`, `user`, `submitted_at`; primary key (`form`, `user`)                                                   | The "has answered" mark. Drives one answer per person, the x / y counts and the "not answered yet" list |

Enum `form_question_type`: `short_text`, `long_text`, `single_choice`,
`multi_choice`, `scale`, `number`, `date`, `place`. A place answer stores the
same shape as an event's place (name plus coordinates), picked with the existing
place search.

Changing questions after answers come in: wording and new questions are fine;
deleting a question or changing its type is blocked once a response exists, so
old answers stay readable. Choice options keep their ids, so renaming one keeps
its counts.

## RLS, RPCs and how anonymity holds

All writes to answers go through one `security definer` RPC, so the rules live
in one place and the client never inserts rows itself.

- `can_manage_form(form)`: true for the creator and for admins of the form's
  group. Used by every manage policy.
- `is_form_member(form)`: true for members and admins of the form's group.
- `forms`, `form_questions`: select for members and managers; insert needs
  `authorize('forms.create')` plus membership; update and delete need
  `can_manage_form`.
- `form_responses`: select for managers, and for the author of a named response.
  No insert, update or delete policy.
- `form_submissions`: select own row; managers see all rows of named forms and
  only the count of anonymous ones (through a count RPC).
- `submit_form_response(form, answers)`: checks membership, deadline and
  `closed_at`, required questions, answer types and choice ids, then upserts the
  caller's response (matched on `auth.uid()`) and the submission. The same call
  serves the first answer and every later edit, for named and anonymous forms.
- `form_results(form)`: managers only; returns per-question counts, averages and
  text answers for the summary tab.

### How anonymous answers stay hidden (Karl's choice, 2026-11-28)

Anonymous means hidden from the creator and the group admins, not from the
database owner. People can still edit their anonymous answer until the deadline.

1. `form_responses.user` gets a column-level revoke for `authenticated`, so no
   select or API call returns it.
2. `my_form_response(form)` returns the caller's own answers for editing, found
   by `auth.uid()` on the server.
3. `form_results(form)` returns anonymous answers without user and timestamps,
   so a manager only sees "Antwort 3 von 12".
4. New tables are not audited since `20261110130000_slim_audit_log`, and these
   stay unaudited.
5. The answer screen says it plainly: "Ersteller und Gruppen-Admins sehen nicht,
   von wem die Antworten sind."

Still possible: someone with direct database access (the Supabase owner, the
service role, backups) can link answers to people. Hashing the user id would not
change that, because a few hundred ids are easy to try.

## Screens and flows

Every screen follows `docs/DESIGN_PHILOSOPHY.md`: topic cards, settings behind
switches, inline validation, de/en strings, 360 px first. The mockups are in
`mockups/` (plain HTML, open in a browser); the PNGs below are screenshots of
them. Names and data in the mockups are made up.

| Screen          | Route                    | What it shows                                                                                                                                  |
| --------------- | ------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| Forms list      | `/forms`                 | Open / closed switch; "not answered yet" rows first with an orange edge and a Fill in button; answered rows with a pill; own forms with x / y |
| Answer a form   | `/forms/:id`             | Progress bar, anonymity notice, one card per question, inline "please choose an answer", sticky send button with the deadline                 |
| Create / edit   | full-screen dialog       | Basics (title, description, group), Settings (anonymous, deadline), Questions (type grid, options, required switch)                           |
| Results         | `/forms/:id` for managers | Hero with x of y answered, Summary / Single answers switch, charts for choice and scale, number totals, text answers, "not answered yet" for named forms |
| Phone landscape | same                     | Content in a 560 px column, padded by the left and right safe-area insets, footer above the home indicator                                    |
| Laptop          | from 1280 px             | Forms table (capped at 52rem) with the form or its results in the panel on the right, like events                                              |
| Laptop builder  | from 1024 px             | Centred window, Basics and Settings left, Questions right                                                                                       |

Entry points: a sidebar item "Formulare" with a badge for unanswered forms, an
attention row on the home page, and a forms section on the group page. No
manifest shortcut, since players without the feature would be locked out. Close
and delete live in a danger zone in the edit dialog.

### Phone

| 1 · Forms list                | 2 · Answering                     | 3 · Creating                       | 4 · Results                        |
| ----------------------------- | --------------------------------- | ---------------------------------- | ---------------------------------- |
| ![Forms list](1-list.png)     | ![Answering a form](2-answer.png) | ![Creating a form](3-builder.png)  | ![Results](4-results.png)          |

### Phone landscape

![Answering in landscape](5-answer-landscape.png)

### Laptop

![List and results side by side](6-results-laptop.png)

![Builder as a centred window](7-builder-laptop.png)

## Build order and tests

Two PRs into `master`, each with its tests in the same PR (see `CLAUDE.md`).

1. **PR 1: answer forms.** Migration (enum, four tables, RLS, the RPCs, feature
   and permission rows), `FormsRepository` and `src/tanstack/forms.ts`, the
   list, the answer screen, the builder, sidebar item and home attention row.
   - DB tests: a non-member can't read a form; a member can't read others'
     responses; no API read returns the user of an anonymous response, not even
     for the creator or a group admin; a second submit updates the same
     response; an answer changes until the deadline and not after; `anonymous`
     can't flip after the first submission.
   - Vitest: repository mapping and the submit mutation. Playwright: create a
     form, answer it as another user, see the answered pill (new `forms.*`
     flows in `e2e/coverage-manifest.json`).
2. **PR 2: results.** `form_results` RPC, the results screen with summary and
   single answers, the laptop panel, the group page section.
   - DB test: only the creator and group admins get results. Playwright: result
     counts after two answers, plus a `@wide` spec for the side panel.

Playwright doesn't run on PR checks, so each PR dispatches the "Playwright
tests" workflow on its branch before merge.

## Open questions for Karl

Each has the default the mockups use.

- [ ] **Name in the app:** "Formulare" or "Umfragen"? Default: Formulare.
- [ ] **Anonymous forms, who answered:** may the manager see the names of people
      who have or haven't answered? Default: only the count, since names plus a
      small group can give answers away.
- [ ] **Small anonymous groups:** hide anonymous results until at least 3 people
      answered? Default: yes.
- [ ] **Subgroups:** should members of a parent group also answer forms of its
      subgroups, like they see subgroup events? Default: no, only the form's own
      group.
- [ ] **Single answers view on anonymous forms:** show each anonymous response
      as "Antwort 3 von 12"? Default: yes, without names or times.
- [ ] **Place questions:** keep them in v1? They need the place picker inside
      the answer screen, the most work of the eight types. Default: keep.
- [ ] **Export:** a CSV download of results in v1, or later? Default: later.
- [ ] **In-app notification:** an entry in the notifications list (no push) when
      a form opens? Default: no, only the badge and the home row.
