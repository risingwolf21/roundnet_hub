-- Storage buckets for the CI / local e2e stack ONLY (applied by playwright.yml after
-- `supabase start`; never a migration). The buckets are not in the repo (production: dashboard).
-- Public, like production. Their policies come from the migrations
-- (20261202090000_security_audit_fixes.sql), e.g. each user manages files in their own folder
-- of the `user` bucket (avatar upload: <user id>/<file>, see src/tanstack/user.ts).
insert into storage.buckets (id, name, public) values ('user', 'user', true), ('challenge', 'challenge', true)
on conflict (id) do nothing;
