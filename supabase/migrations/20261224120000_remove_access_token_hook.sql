-- The access token hook wrote permissions and features into the login token, but nothing reads them: the app loads
-- user_grants_view and RLS asks public.authorize(), so both see a change right away instead of at the next token refresh.
-- The hook must be switched off in the dashboard (Authentication > Hooks) before this runs, or every login fails.
drop policy if exists "Allow auth admin to read" on public.group_features;
drop policy if exists "Allow auth admin to read" on public.group_permissions;
drop policy if exists "Allow auth admin to read" on public.group_user_mapping;

revoke all on public.group_features, public.group_permissions, public.group_user_mapping from supabase_auth_admin;

drop function if exists public.custom_access_token_hook(jsonb);
drop function if exists util.custom_access_token_hook(jsonb);
drop function if exists util.jwt_has_permission(text);
drop function if exists util.jwt_claims();
