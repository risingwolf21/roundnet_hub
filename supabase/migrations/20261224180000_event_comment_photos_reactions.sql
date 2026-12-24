-- Event chat: photos and emoji reactions.
--
--   * Photos: up to 4 per message. The files live in the private storage bucket `event-comment` at
--     <event id>/<file id>.jpg and are shown through signed URLs; event_comments.images lists them in
--     order. The app uploads first and then writes the message. A message may be photos only.
--   * Reactions: one of six emojis per person and message, the same as for announcements. Whoever reads
--     the chat sees who reacted; whoever may write in it may react. No push. Not in the realtime
--     publication, because realtime sends rows without checking who may see a deleted one.
--   * Files no message names (upload without a message, deleted message or event) are removed nightly by
--     the edge function announcement-image-cleanup, which also cleans the announcement bucket.

-- ---------------------------------------------------------------------
-- 1. Photos
-- ---------------------------------------------------------------------
alter table public.event_comments add column if not exists images text[] not null default '{}';

alter table public.event_comments drop constraint if exists event_comments_images_check;
-- Every file must sit in the event's own folder, so a message can never point at another event's file.
alter table public.event_comments add constraint event_comments_images_check check (
  cardinality(images) <= 4
  and array_position(images, null) is null
  and array_to_string(images, '|') ~ ('^(' || event::text || '/[0-9a-f-]+\.jpg(\||$))*$')
);

comment on column public.event_comments.images is 'Photos of the message (bucket event-comment, path <event id>/<file>), in order.';

insert into storage.buckets (id, name, public, allowed_mime_types, file_size_limit)
values ('event-comment', 'event-comment', false, array['image/jpeg'], 5242880)
on conflict (id) do update
  set public = false, allowed_mime_types = excluded.allowed_mime_types, file_size_limit = excluded.file_size_limit;

-- Same rules as for the messages (comments_select, comments_insert_own). The CASE keeps the uuid cast away
-- from other names.
create policy "event-comment bucket: writers insert" on storage.objects for insert to authenticated
  with check (
    bucket_id = 'event-comment'
    and (select public.authorize('event.comment'))
    and case when name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f-]+\.jpg$'
             then public.is_full_member_of_event((storage.foldername(name))[1]::uuid)
             else false end
  );
create policy "event-comment bucket: readers read" on storage.objects for select to authenticated
  using (
    bucket_id = 'event-comment'
    and (select public.authorize('event.comment'))
    and case when name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/'
             then public.is_full_member_of_event((storage.foldername(name))[1]::uuid)
                  or public.is_parent_member_of_event((storage.foldername(name))[1]::uuid)
             else false end
  );
create policy "event-comment bucket: uploader deletes" on storage.objects for delete to authenticated
  using (bucket_id = 'event-comment' and owner_id = (select auth.uid())::text);

-- Files older than a day (an upload in progress is never touched) that no message names.
create or replace function public.event_comment_orphan_images(p_limit integer default 1000)
returns setof text
language sql
stable
security definer
set search_path = ''
as $$
  select o.name
  from storage.objects o
  where o.bucket_id = 'event-comment'
    and o.created_at < now() - interval '1 day'
    and not exists (
      select 1 from public.event_comments c
      where c.event::text = (storage.foldername(o.name))[1] and o.name = any (c.images)
    )
  order by o.created_at
  limit p_limit;
$$;

revoke all on function public.event_comment_orphan_images(integer) from public, anon, authenticated;
grant execute on function public.event_comment_orphan_images(integer) to service_role;

-- ---------------------------------------------------------------------
-- 2. Push: a message with only photos has no text
-- ---------------------------------------------------------------------
create or replace function notifications._trg_event_comment_created_to_notify()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_state text;
  v_text text := new.comment;
begin
  if btrim(v_text) = '' and cardinality(new.images) > 0 then
    v_text := '📷';
  end if;
  begin
    perform notifications.notify_event_comment_created(new."event", new.id, v_text, new."user");
  exception when others then
    get stacked diagnostics v_state = returned_sqlstate;
    insert into util.background_errors(source, op, ref_id, message, details)
    values (format('%s', TG_RELID::regclass), 'notify_event_comment_created', new.id, sqlerrm, jsonb_build_object(
      'row', pg_catalog.to_jsonb(new),
      'op', TG_OP,
      'state', v_state
    ));
  end;
  return new;
end;
$$;

-- ---------------------------------------------------------------------
-- 3. Reactions
-- ---------------------------------------------------------------------
-- Its own id as the key on purpose: with (comment, "user") as the key, PostgREST would see a second way from
-- a message to a user (everyone who reacted), and the app's query for the writer would be ambiguous.
create table if not exists public.event_comment_reactions (
  id         uuid primary key default gen_random_uuid(),
  comment    uuid not null references public.event_comments(id) on delete cascade,
  "user"     uuid not null default auth.uid() references public."user"(id) on delete cascade,
  emoji      text not null constraint event_comment_reactions_emoji_check check (emoji in ('👍', '❤️', '😂', '😮', '💪', '🎉')),
  created_at timestamptz not null default now(),
  constraint event_comment_reactions_comment_user_key unique (comment, "user")
);

create index if not exists idx_event_comment_reactions_user on public.event_comment_reactions ("user");

comment on table public.event_comment_reactions is 'One emoji reaction per person and message in the event chat.';

alter table public.event_comment_reactions enable row level security;

-- Supabase grants everything on new tables to the API roles by default; start from nothing.
revoke all on public.event_comment_reactions from anon, authenticated;
grant select, delete on public.event_comment_reactions to authenticated;
grant insert (comment, "user", emoji) on public.event_comment_reactions to authenticated;
grant update (emoji) on public.event_comment_reactions to authenticated;
grant all on public.event_comment_reactions to service_role;

-- The subqueries on event_comments run with that table's own policies: a reaction is visible with its message.
create policy event_comment_reactions_select on public.event_comment_reactions
  for select to authenticated
  using (exists (select 1 from public.event_comments c where c.id = event_comment_reactions.comment));

create policy event_comment_reactions_insert on public.event_comment_reactions
  for insert to authenticated
  with check (
    "user" = (select auth.uid())
    and exists (select 1 from public.event_comments c
                where c.id = event_comment_reactions.comment and public.is_full_member_of_event(c.event))
  );

create policy event_comment_reactions_update on public.event_comment_reactions
  for update to authenticated
  using ("user" = (select auth.uid()))
  with check (
    "user" = (select auth.uid())
    and exists (select 1 from public.event_comments c
                where c.id = event_comment_reactions.comment and public.is_full_member_of_event(c.event))
  );

create policy event_comment_reactions_delete on public.event_comment_reactions
  for delete to authenticated
  using ("user" = (select auth.uid()));

create policy guests_blocked on public.event_comment_reactions as restrictive for all to authenticated
  using (not (select public.is_guest())) with check (not (select public.is_guest()));

select audit.attach_trigger_for_table('public', 'event_comment_reactions');
