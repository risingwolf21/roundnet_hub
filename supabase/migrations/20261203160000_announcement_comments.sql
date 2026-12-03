-- Announcements (part 3): reactions and comments.
--
--   * Reactions: one of six emojis per person and announcement. Picking another replaces it, tapping
--     your own removes it. Everyone who sees the announcement sees who reacted. No push.
--   * Comments: like the event chat, with one reply level. Everyone who sees the announcement reads
--     and writes them, unless its managers switched comments off (announcements.comments_enabled).
--     The writer, the author and the admins of its groups may delete a comment.
--   * A new comment pushes the announcement's author and, for a reply, the writer of the comment it
--     answers (topic announcement.comment.created), never the writer themselves.

-- ---------------------------------------------------------------------
-- 1. Comments switch, notification topic
-- ---------------------------------------------------------------------
alter table public.announcements add column if not exists comments_enabled boolean not null default true;

grant update (title, body, event, pinned_until, comments_enabled) on public.announcements to authenticated;

insert into notifications.notification_topics (topic, scope_type, description, default_enabled)
values ('announcement.comment.created', 'announcement', 'Neuer Kommentar zu einer Ankündigung', true)
on conflict (topic) do nothing;

-- ---------------------------------------------------------------------
-- 2. Tables
-- ---------------------------------------------------------------------
create table if not exists public.announcement_reactions (
  announcement uuid not null references public.announcements(id) on delete cascade,
  "user"       uuid not null default auth.uid() references public."user"(id) on delete cascade,
  emoji        text not null constraint announcement_reactions_emoji_check check (emoji in ('👍', '❤️', '😂', '😮', '💪', '🎉')),
  created_at   timestamptz not null default now(),
  primary key (announcement, "user")
);

create index if not exists idx_announcement_reactions_user on public.announcement_reactions ("user");

-- "user" has no ON DELETE action, like event_comments.
create table if not exists public.announcement_comments (
  id           uuid primary key default gen_random_uuid(),
  announcement uuid not null references public.announcements(id) on delete cascade,
  "user"       uuid not null default auth.uid() references public."user"(id),
  comment      text not null constraint announcement_comments_comment_check check (char_length(btrim(comment)) between 1 and 2000),
  reply_to     uuid references public.announcement_comments(id) on delete cascade,
  created_at   timestamptz not null default now()
);

create index if not exists idx_announcement_comments_announcement on public.announcement_comments (announcement, created_at);
create index if not exists idx_announcement_comments_user on public.announcement_comments ("user");
create index if not exists idx_announcement_comments_reply_to on public.announcement_comments (reply_to);

comment on table public.announcement_reactions is 'One emoji reaction per person and announcement.';
comment on table public.announcement_comments is 'Comments on announcements, with one reply level.';

-- A reply answers a top-level comment of the same announcement.
create or replace function public.trg_announcement_comments_reply_depth()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.reply_to is not null and not exists (
    select 1 from public.announcement_comments p
    where p.id = new.reply_to and p.announcement = new.announcement and p.reply_to is null
  ) then
    raise exception 'a reply must answer a top-level comment of the same announcement' using errcode = '23514';
  end if;
  return new;
end;
$$;

drop trigger if exists announcement_comments_reply_depth on public.announcement_comments;
create trigger announcement_comments_reply_depth
  before insert or update of reply_to, announcement on public.announcement_comments
  for each row execute function public.trg_announcement_comments_reply_depth();

-- ---------------------------------------------------------------------
-- 3. Row level security
-- ---------------------------------------------------------------------
alter table public.announcement_reactions enable row level security;
alter table public.announcement_comments enable row level security;

-- Supabase grants everything on new tables to the API roles by default; start from nothing.
revoke all on public.announcement_reactions, public.announcement_comments from anon, authenticated;
grant select, delete on public.announcement_reactions, public.announcement_comments to authenticated;
grant insert (announcement, "user", emoji) on public.announcement_reactions to authenticated;
grant update (emoji) on public.announcement_reactions to authenticated;
grant insert (announcement, "user", comment, reply_to) on public.announcement_comments to authenticated;
grant all on public.announcement_reactions, public.announcement_comments to service_role;

drop policy if exists announcement_reactions_select on public.announcement_reactions;
create policy announcement_reactions_select on public.announcement_reactions
  for select to authenticated
  using (public.can_see_announcement(announcement));

drop policy if exists announcement_reactions_insert on public.announcement_reactions;
create policy announcement_reactions_insert on public.announcement_reactions
  for insert to authenticated
  with check ("user" = (select auth.uid()) and public.can_see_announcement(announcement));

drop policy if exists announcement_reactions_update on public.announcement_reactions;
create policy announcement_reactions_update on public.announcement_reactions
  for update to authenticated
  using ("user" = (select auth.uid()) and public.can_see_announcement(announcement))
  with check ("user" = (select auth.uid()) and public.can_see_announcement(announcement));

drop policy if exists announcement_reactions_delete on public.announcement_reactions;
create policy announcement_reactions_delete on public.announcement_reactions
  for delete to authenticated
  using ("user" = (select auth.uid()) and public.can_see_announcement(announcement));

drop policy if exists announcement_comments_select on public.announcement_comments;
create policy announcement_comments_select on public.announcement_comments
  for select to authenticated
  using (public.can_see_announcement(announcement));

drop policy if exists announcement_comments_insert on public.announcement_comments;
create policy announcement_comments_insert on public.announcement_comments
  for insert to authenticated
  with check (
    "user" = (select auth.uid())
    and public.can_see_announcement(announcement)
    and exists (select 1 from public.announcements a where a.id = announcement_comments.announcement and a.comments_enabled)
  );

drop policy if exists announcement_comments_delete on public.announcement_comments;
create policy announcement_comments_delete on public.announcement_comments
  for delete to authenticated
  using ("user" = (select auth.uid()) or public.can_manage_announcement(announcement));

-- Guests (anonymous trial accounts) never see announcements (see 20261109150000_guest_trials, section 7).
drop policy if exists guests_blocked on public.announcement_reactions;
create policy guests_blocked on public.announcement_reactions as restrictive for all to authenticated
  using (not (select public.is_guest())) with check (not (select public.is_guest()));
drop policy if exists guests_blocked on public.announcement_comments;
create policy guests_blocked on public.announcement_comments as restrictive for all to authenticated
  using (not (select public.is_guest())) with check (not (select public.is_guest()));

select audit.attach_trigger_for_table('public', 'announcement_reactions');
select audit.attach_trigger_for_table('public', 'announcement_comments');

-- ---------------------------------------------------------------------
-- 4. Push for new comments
-- ---------------------------------------------------------------------
create or replace function notifications.notify_announcement_comment_created(p_announcement uuid, p_comment uuid, p_text text, p_writer uuid, p_reply_to uuid)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_title text;
  v_author uuid;
  v_name text;
  v_body text;
  v_recipients uuid[];
begin
  select a.title, a.author into v_title, v_author from public.announcements a where a.id = p_announcement;

  select coalesce(nullif(u."displayName", ''), u.name) into v_name from public."user" u where u.id = p_writer;

  v_recipients := array(
    select distinct r
    from unnest(array[v_author, (select c."user" from public.announcement_comments c where c.id = p_reply_to)]) r
    where r is not null and r <> p_writer
  );

  v_body := left(regexp_replace(btrim(coalesce(p_text, '')), '\s+', ' ', 'g'), 140);

  return notifications.notify_emit(
    v_recipients,
    'announcement.comment.created',
    coalesce(v_name, '?') || ' kommentierte: ' || v_title,
    v_body,
    jsonb_build_object('announcement', p_announcement, 'comment', p_comment, 'url', '/announcements/' || p_announcement::text),
    'announcement',
    p_announcement,
    'normal',
    'announcement',
    p_announcement,
    coalesce(v_name, '?') || ' commented: ' || v_title,
    v_body
  );
end;
$$;

create or replace function notifications._trg_announcement_comment_created_to_notify()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare v_state text;
begin
  begin
    perform notifications.notify_announcement_comment_created(new.announcement, new.id, new.comment, new."user", new.reply_to);
  exception when others then
    get stacked diagnostics v_state = returned_sqlstate;
    insert into util.background_errors(source, op, ref_id, message, details)
    values (format('%s', TG_RELID::regclass), 'notify_announcement_comment_created', new.id, sqlerrm, jsonb_build_object(
      'row', pg_catalog.to_jsonb(new),
      'op', TG_OP,
      'state', v_state
    ));
  end;
  return new;
end;
$$;

revoke all on function notifications.notify_announcement_comment_created(uuid, uuid, text, uuid, uuid) from public, anon, authenticated;
revoke all on function notifications._trg_announcement_comment_created_to_notify() from public, anon, authenticated;

drop trigger if exists trg_announcement_comment_created_to_notify on public.announcement_comments;
create trigger trg_announcement_comment_created_to_notify
  after insert on public.announcement_comments
  for each row execute function notifications._trg_announcement_comment_created_to_notify();

-- ---------------------------------------------------------------------
-- 5. What the app reads: the view gains comments_enabled and comment_count
-- ---------------------------------------------------------------------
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
       public.can_manage_announcement(a.id) as can_manage,
       a.comments_enabled,
       (select count(*)::int from public.announcement_comments c where c.announcement = a.id) as comment_count
from public.announcements a
left join public."user" u on u.id = a.author
left join public.announcement_reads r on r.announcement = a.id and r."user" = (select auth.uid());

grant select on public.announcements_user_view to authenticated;
