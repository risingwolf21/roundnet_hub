# Restrict user email exposure

## The problem
RLS policy `user_select_members` on `public."user"` lets **any** user who is a `user`/`admin`
in **any** group read the **whole** `user` row — including `email` — of **every** user in the
tenant (not just people in shared groups). Reproduced as a plain member: all users' emails
returned. This is live in both tenants and was listed as an open follow-up in the 2026‑12‑02 audit.

The app itself already treats email as privileged: it is only shown to `users.manage`
(`SearchAndSelectUsersDialog`), to group admins (`MemberRow`), or on admin screens
(`UserTable`, `GrantsManager`, payments). So no ordinary member needs to see any email.

## Why this isn't a one-line fix
- RLS is **row**-level. It can hide *which rows* you see, not the `email` *column* on a row you
  can otherwise see (needed for name/avatar in pickers).
- A column `GRANT`/`REVOKE` is **role**-level (`authenticated` is one role for everyone), so it
  can't express "managers only".
- Scoping the policy to *shared-group* rows does **not** fix Karlsruhe, where everyone is in one
  "Roundnet Club" group → shared-group still = everyone.

So the real fix separates `email` from the broadly-readable row. Two options:

### Option A (recommended) — move `email` into `user_private`
- New table `public.user_private(user uuid pk → user.id, email text)`, RLS: readable by self +
  `users.manage`/`grants.manage`/`supabase.admin` + group admins of a shared group.
- `trg_handle_new_auth_user` / `trg_sync_auth_email_to_user` write `user_private.email` instead of
  `user.email`; drop `user.email`.
- Repoint the ~5 reads that need email (admin user list, grants manager, payments,
  member rows, edit-user dialog) to join `user_private`.
- Pros: email is simply not present on the public row; `user(*)` embeds stop leaking it. Clean end state.
- Cons: migration + generated-types refresh + touches auth triggers and those 5 screens + tests.

### Option B — privileged view, keep the column
- Keep `user.email` but `REVOKE SELECT (email) ... FROM authenticated`; expose a `security_invoker`
  view `user_with_contact` that returns `email` only when the viewer is privileged.
- Cons: every `select('*')` / `user(*)` embed on `user` must become an explicit column list (the
  revoked `email` column makes `*` fail for everyone), which is more churn than Option A, spread wider.

## Recommendation
**Option A.** It matches the app's own model (email is admin-only), fully fixes Karlsruhe, and the
blast radius is contained to the auth triggers + 5 known reads. I'll build it on this branch once you
confirm — including pgTAP (a plain member can read names but not emails; a manager can), updated
unit tests, and a Playwright check that the admin user list + grants manager still show emails.

## Open questions for Karl
1. Option A or B?
2. Should **group admins** see the emails of members in their own groups (I assume yes — needed for
   the member list), or only platform `users.manage`/`grants.manage` holders?
