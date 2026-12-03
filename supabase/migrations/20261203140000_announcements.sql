-- Announcements (part 1): group posts with a push to every member, like a WhatsApp community message.
--
--   * An announcement belongs to one or more groups (announcement_groups). Full members (user, admin)
--     of those groups see it; so do its author and holders of supabase.admin.
--   * create_announcement() creates it: holders of announcements.create post to groups they are a
--     full member of, supabase.admin to any group. Every group needs the feature `announcements`.
--     Everyone in the groups gets one push (topic announcement.created), however many of the groups
--     they are in.
--   * The author and the admins of its groups may edit and delete it and see who has read it
--     (announcement_read_status). Editing sends nothing.
--   * Images, reactions and comments follow in later migrations.

-- ---------------------------------------------------------------------
-- 1. Right, feature, notification topic
-- ---------------------------------------------------------------------
insert into public.permissions(name, description)
values ('announcements.create', 'Ankündigungen erstellen')
on conflict (name) do nothing;

insert into public.features(name, description)
values ('announcements', 'Ankündigungen')
on conflict (name) do nothing;

-- On for every existing group at launch; new groups get it in the grants manager like other features.
insert into public.group_features("group", feature)
select g.id, 'announcements' from public.event_group g
on conflict do nothing;

insert into notifications.notification_topics (topic, scope_type, description, default_enabled)
values ('announcement.created', 'announcement', 'Neue Ankündigung', true)
on conflict (topic) do nothing;

-- ---------------------------------------------------------------------
-- 2. Tables
-- ---------------------------------------------------------------------
create table if not exists public.announcements (
  id           uuid primary key default gen_random_uuid(),
  author       uuid default auth.uid() references public."user"(id) on delete set null,
  title        text not null constraint announcements_title_check check (char_length(btrim(title)) between 1 and 120),
  body         text not null default '' constraint announcements_body_check check (char_length(body) <= 4000),
  event        uuid references public.events(id) on delete set null,
  pinned_until timestamptz,
  created_at   timestamptz not null default now(),
  edited_at    timestamptz
);

create index if not exists idx_announcements_author on public.announcements (author);
create index if not exists idx_announcements_event on public.announcements (event);
create index if not exists idx_announcements_created_at on public.announcements (created_at desc);

create table if not exists public.announcement_groups (
  announcement uuid not null references public.announcements(id) on delete cascade,
  "group"      uuid not null references public.event_group(id) on delete cascade,
  primary key (announcement, "group")
);

create index if not exists idx_announcement_groups_group on public.announcement_groups ("group");

create table if not exists public.announcement_reads (
  announcement uuid not null references public.announcements(id) on delete cascade,
  "user"       uuid not null default auth.uid() references public."user"(id) on delete cascade,
  read_at      timestamptz not null default now(),
  primary key (announcement, "user")
);

create index if not exists idx_announcement_reads_user on public.announcement_reads ("user");

comment on table public.announcements is 'Group posts with a push to every member. Created through create_announcement().';
comment on table public.announcement_reads is 'Who opened an announcement and when (set by mark_announcement_read).';

-- ---------------------------------------------------------------------
-- 3. Who may see and manage an announcement
-- ---------------------------------------------------------------------
create or replace function public.can_see_announcement(p_announcement uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.announcements a
                 where a.id = p_announcement and a.author = (select auth.uid()))
      or exists (select 1 from public.announcement_groups ag
                 where ag.announcement = p_announcement and public.is_full_member_of_group(ag."group"))
      or coalesce(public.authorize('supabase.admin'), false);
$$;

create or replace function public.can_manage_announcement(p_announcement uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.announcements a
                 where a.id = p_announcement and a.author = (select auth.uid()))
      or exists (select 1 from public.announcement_groups ag
                 where ag.announcement = p_announcement and public.is_user_admin_in_group(ag."group"))
      or coalesce(public.authorize('supabase.admin'), false);
$$;

revoke all on function public.can_see_announcement(uuid) from public, anon;
revoke all on function public.can_manage_announcement(uuid) from public, anon;
grant execute on function public.can_see_announcement(uuid) to authenticated, service_role;
grant execute on function public.can_manage_announcement(uuid) to authenticated, service_role;

-- ---------------------------------------------------------------------
-- 4. Row level security
-- ---------------------------------------------------------------------
alter table public.announcements enable row level security;
alter table public.announcement_groups enable row level security;
alter table public.announcement_reads enable row level security;

-- Created only through create_announcement(); the author and the creation time never change.
-- Supabase grants everything on new tables to the API roles by default; start from nothing.
revoke all on public.announcements, public.announcement_groups, public.announcement_reads from anon, authenticated;
grant select, delete on public.announcements to authenticated;
grant update (title, body, event, pinned_until) on public.announcements to authenticated;
grant select on public.announcement_groups to authenticated;
grant select on public.announcement_reads to authenticated;
grant all on public.announcements, public.announcement_groups, public.announcement_reads to service_role;

drop policy if exists announcements_select on public.announcements;
create policy announcements_select on public.announcements
  for select to authenticated
  using (public.can_see_announcement(id));

drop policy if exists announcements_update on public.announcements;
create policy announcements_update on public.announcements
  for update to authenticated
  using (public.can_manage_announcement(id))
  with check (public.can_manage_announcement(id));

drop policy if exists announcements_delete on public.announcements;
create policy announcements_delete on public.announcements
  for delete to authenticated
  using (public.can_manage_announcement(id));

drop policy if exists announcement_groups_select on public.announcement_groups;
create policy announcement_groups_select on public.announcement_groups
  for select to authenticated
  using (public.can_see_announcement(announcement));

-- Everyone sees their own reads; the author and the group admins see everyone's.
drop policy if exists announcement_reads_select on public.announcement_reads;
create policy announcement_reads_select on public.announcement_reads
  for select to authenticated
  using ("user" = (select auth.uid()) or public.can_manage_announcement(announcement));

-- Guests (anonymous trial accounts) never see announcements (see 20261109150000_guest_trials, section 7).
drop policy if exists guests_blocked on public.announcements;
create policy guests_blocked on public.announcements as restrictive for all to authenticated
  using (not (select public.is_guest())) with check (not (select public.is_guest()));
drop policy if exists guests_blocked on public.announcement_groups;
create policy guests_blocked on public.announcement_groups as restrictive for all to authenticated
  using (not (select public.is_guest())) with check (not (select public.is_guest()));
drop policy if exists guests_blocked on public.announcement_reads;
create policy guests_blocked on public.announcement_reads as restrictive for all to authenticated
  using (not (select public.is_guest())) with check (not (select public.is_guest()));

select audit.attach_trigger_for_table('public', 'announcements');
select audit.attach_trigger_for_table('public', 'announcement_groups');
select audit.attach_trigger_for_table('public', 'announcement_reads');

-- A changed title or text shows "bearbeitet".
create or replace function public.trg_announcements_edited_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.title is distinct from old.title or new.body is distinct from old.body then
    new.edited_at := now();
  end if;
  return new;
end;
$$;

drop trigger if exists announcements_edited_at on public.announcements;
create trigger announcements_edited_at
  before update on public.announcements
  for each row execute function public.trg_announcements_edited_at();

-- ---------------------------------------------------------------------
-- 5. What the app reads
-- ---------------------------------------------------------------------
-- One row per announcement the caller may see. `is_new`: not opened yet and at most 14 days old, so
-- people who join a group later are not greeted by its whole history as unread.
create or replace view public.announcements_user_view with (security_invoker = on) as
select a.id,
       a.author,
       u."displayName" as author_name,
       u."avatarUrl" as author_avatar,
       a.title,
       a.body,
       a.event,
       a.pinned_until,
       a.created_at,
       a.edited_at,
       array(select ag."group" from public.announcement_groups ag where ag.announcement = a.id order by ag."group") as groups,
       r.read_at,
       (r.read_at is null and a.created_at > now() - interval '14 days') as is_new,
       (a.pinned_until is not null and a.pinned_until > now()) as is_pinned,
       public.can_manage_announcement(a.id) as can_manage
from public.announcements a
left join public."user" u on u.id = a.author
left join public.announcement_reads r on r.announcement = a.id and r."user" = (select auth.uid());

grant select on public.announcements_user_view to authenticated;

-- ---------------------------------------------------------------------
-- 6. Functions
-- ---------------------------------------------------------------------
create or replace function public.create_announcement(
  p_title text,
  p_body text,
  p_groups uuid[],
  p_event uuid default null,
  p_pinned_until timestamptz default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_groups uuid[];
  v_id uuid;
  v_recipients uuid[];
  v_body text;
begin
  if v_uid is null or public.is_guest() then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  v_groups := array(select distinct g from unnest(coalesce(p_groups, '{}')) g where g is not null);
  if cardinality(v_groups) = 0 then
    raise exception 'announcement needs at least one group' using errcode = '22023';
  end if;

  if not coalesce(public.authorize('supabase.admin'), false) then
    if not coalesce(public.authorize('announcements.create'), false) then
      raise exception 'forbidden' using errcode = '42501';
    end if;
    if exists (select 1 from unnest(v_groups) g where not public.is_full_member_of_group(g)) then
      raise exception 'not a member of every group' using errcode = '42501';
    end if;
  end if;

  if exists (select 1 from unnest(v_groups) g
             where not exists (select 1 from public.group_features gf
                               where gf."group" = g and gf.feature = 'announcements')) then
    raise exception 'announcements are off in one of the groups' using errcode = '42501';
  end if;

  if p_event is not null and not exists (select 1 from public.events e where e.id = p_event) then
    raise exception 'event not found' using errcode = '22023';
  end if;

  insert into public.announcements (author, title, body, event, pinned_until)
  values (v_uid, btrim(p_title), coalesce(btrim(p_body), ''), p_event, p_pinned_until)
  returning id into v_id;

  insert into public.announcement_groups (announcement, "group")
  select v_id, g from unnest(v_groups) g;

  insert into public.announcement_reads (announcement, "user") values (v_id, v_uid);

  v_recipients := array(
    select distinct gum."user"
    from public.group_user_mapping gum
    where gum."group" = any (v_groups)
      and gum.role in ('user'::public."GroupRole", 'admin'::public."GroupRole")
      and gum."user" <> v_uid
  );

  v_body := nullif(left(regexp_replace(coalesce(btrim(p_body), ''), '\s+', ' ', 'g'), 140), '');

  perform notifications.notify_emit(
    v_recipients,
    'announcement.created',
    btrim(p_title),
    coalesce(v_body, 'Neue Ankündigung'),
    jsonb_build_object('announcement', v_id, 'url', '/announcements/' || v_id::text),
    'announcement',
    v_id,
    'normal',
    'announcement',
    v_id,
    null,
    coalesce(v_body, 'New announcement')
  );

  return v_id;
end;
$$;

revoke all on function public.create_announcement(text, text, uuid[], uuid, timestamptz) from public, anon;
grant execute on function public.create_announcement(text, text, uuid[], uuid, timestamptz) to authenticated;

-- Opening an announcement marks it read (once; the first time counts).
create or replace function public.mark_announcement_read(p_announcement uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or public.is_guest() or not public.can_see_announcement(p_announcement) then
    return;
  end if;

  insert into public.announcement_reads (announcement, "user")
  values (p_announcement, auth.uid())
  on conflict do nothing;
end;
$$;

revoke all on function public.mark_announcement_read(uuid) from public, anon;
grant execute on function public.mark_announcement_read(uuid) to authenticated;

-- Read status for the author and the group admins: every current full member of the groups (and
-- everyone who read it, even after leaving), with the time they opened it or NULL.
create or replace function public.announcement_read_status(p_announcement uuid)
returns table (user_id uuid, display_name text, avatar_url text, read_at timestamptz)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.can_manage_announcement(p_announcement) then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  return query
  with audience as (
    select gum."user" as uid
    from public.announcement_groups ag
    join public.group_user_mapping gum on gum."group" = ag."group"
    where ag.announcement = p_announcement
      and gum.role in ('user'::public."GroupRole", 'admin'::public."GroupRole")
    union
    select r."user" from public.announcement_reads r where r.announcement = p_announcement
  )
  select a.uid, coalesce(nullif(u."displayName", ''), u.name), u."avatarUrl", r.read_at
  from audience a
  join public."user" u on u.id = a.uid
  left join public.announcement_reads r on r.announcement = p_announcement and r."user" = a.uid
  where a.uid is distinct from (select an.author from public.announcements an where an.id = p_announcement)
  order by r.read_at nulls last, 2;
end;
$$;

revoke all on function public.announcement_read_status(uuid) from public, anon;
grant execute on function public.announcement_read_status(uuid) to authenticated;
