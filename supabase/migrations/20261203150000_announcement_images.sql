-- Announcements (part 2): up to 4 images per announcement.
--
--   * Files live in the private storage bucket `announcement` at <announcement id>/<file id>.jpg and
--     are shown through signed URLs. announcement_images lists them in order (position 0..3).
--   * Creating: the app picks the announcement id, uploads the files, then calls
--     create_announcement(..., p_id, p_images), which stores the image rows.
--   * Editing: whoever may manage the announcement adds and removes image rows directly.
--   * Files nobody points to (upload without a saved announcement, deleted announcement or image whose
--     file the app could not remove) are removed nightly by the edge function
--     announcement-image-cleanup; the database lists them (announcement_orphan_images), the function
--     deletes them through the Storage API (direct deletes from storage.objects leave the file behind).

-- ---------------------------------------------------------------------
-- 1. Table
-- ---------------------------------------------------------------------
create table if not exists public.announcement_images (
  id           uuid primary key default gen_random_uuid(),
  announcement uuid not null references public.announcements(id) on delete cascade,
  path         text not null,
  position     smallint not null constraint announcement_images_position_check check (position between 0 and 3),
  constraint announcement_images_announcement_position_key unique (announcement, position),
  -- The file must sit in the announcement's own folder, so a row can never point at another
  -- announcement's file.
  constraint announcement_images_path_check check (path ~ ('^' || announcement::text || '/[^/]+$'))
);

create index if not exists idx_announcement_images_announcement on public.announcement_images (announcement);

comment on table public.announcement_images is 'Images of an announcement (bucket announcement, path <announcement id>/<file>), in order.';

alter table public.announcement_images enable row level security;

revoke all on public.announcement_images from anon, authenticated;
grant select, insert, delete on public.announcement_images to authenticated;
grant all on public.announcement_images to service_role;

drop policy if exists announcement_images_select on public.announcement_images;
create policy announcement_images_select on public.announcement_images
  for select to authenticated
  using (public.can_see_announcement(announcement));

drop policy if exists announcement_images_insert on public.announcement_images;
create policy announcement_images_insert on public.announcement_images
  for insert to authenticated
  with check (public.can_manage_announcement(announcement));

drop policy if exists announcement_images_delete on public.announcement_images;
create policy announcement_images_delete on public.announcement_images
  for delete to authenticated
  using (public.can_manage_announcement(announcement));

drop policy if exists guests_blocked on public.announcement_images;
create policy guests_blocked on public.announcement_images as restrictive for all to authenticated
  using (not (select public.is_guest())) with check (not (select public.is_guest()));

select audit.attach_trigger_for_table('public', 'announcement_images');

-- ---------------------------------------------------------------------
-- 2. Storage bucket and policies
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, allowed_mime_types, file_size_limit)
values ('announcement', 'announcement', false, array['image/*'], 5242880)
on conflict (id) do update
  set public = false, allowed_mime_types = excluded.allowed_mime_types, file_size_limit = excluded.file_size_limit;

-- Uploads go into a folder named like a uuid (the announcement id), one level deep. The CASE keeps the
-- uuid cast away from other names.
create policy "announcement bucket: posters insert" on storage.objects for insert to authenticated
  with check (
    bucket_id = 'announcement'
    and name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[^/]+$'
    and ((select public.authorize('announcements.create')) or (select public.authorize('supabase.admin')))
  );
-- The uploader sees their own files before the announcement exists (upload, then create).
create policy "announcement bucket: readers read" on storage.objects for select to authenticated
  using (
    bucket_id = 'announcement'
    and (owner_id = (select auth.uid())::text
         or case when name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/'
                 then public.can_see_announcement((storage.foldername(name))[1]::uuid)
                 else false end)
  );
create policy "announcement bucket: managers delete" on storage.objects for delete to authenticated
  using (
    bucket_id = 'announcement'
    and (owner_id = (select auth.uid())::text
         or case when name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/'
                 then public.can_manage_announcement((storage.foldername(name))[1]::uuid)
                 else false end)
  );

-- ---------------------------------------------------------------------
-- 3. create_announcement with a chosen id and images
-- ---------------------------------------------------------------------
-- New trailing arguments change the signature: drop the old one, so the API has one function.
drop function if exists public.create_announcement(text, text, uuid[], uuid, timestamptz);

create or replace function public.create_announcement(
  p_title text,
  p_body text,
  p_groups uuid[],
  p_event uuid default null,
  p_pinned_until timestamptz default null,
  p_id uuid default null,
  p_images text[] default '{}'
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

  v_id := coalesce(p_id, gen_random_uuid());

  if cardinality(coalesce(p_images, '{}')) > 4 then
    raise exception 'at most 4 images' using errcode = '22023';
  end if;
  if exists (select 1 from unnest(coalesce(p_images, '{}')) p
             where p is null or p !~ ('^' || v_id::text || '/[^/]+$')) then
    raise exception 'image path outside the announcement folder' using errcode = '22023';
  end if;

  insert into public.announcements (id, author, title, body, event, pinned_until)
  values (v_id, v_uid, btrim(p_title), coalesce(btrim(p_body), ''), p_event, p_pinned_until);

  insert into public.announcement_groups (announcement, "group")
  select v_id, g from unnest(v_groups) g;

  insert into public.announcement_images (announcement, path, position)
  select v_id, p, (o - 1)::smallint from unnest(coalesce(p_images, '{}')) with ordinality as x(p, o);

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

revoke all on function public.create_announcement(text, text, uuid[], uuid, timestamptz, uuid, text[]) from public, anon;
grant execute on function public.create_announcement(text, text, uuid[], uuid, timestamptz, uuid, text[]) to authenticated;

-- ---------------------------------------------------------------------
-- 4. Nightly cleanup of files nobody points to
-- ---------------------------------------------------------------------
-- Files older than a day (an upload in progress is never touched) that no announcement_images row
-- names: uploads of an announcement that was never sent, files of deleted announcements or images.
create or replace function public.announcement_orphan_images(p_limit integer default 1000)
returns setof text
language sql
stable
security definer
set search_path = ''
as $$
  select o.name
  from storage.objects o
  where o.bucket_id = 'announcement'
    and o.created_at < now() - interval '1 day'
    and not exists (select 1 from public.announcement_images ai where ai.path = o.name)
  order by o.created_at
  limit p_limit;
$$;

revoke all on function public.announcement_orphan_images(integer) from public, anon, authenticated;
grant execute on function public.announcement_orphan_images(integer) to service_role;

do $$
begin
  perform cron.unschedule('announcement_image_cleanup');
exception when others then
  null;  -- not scheduled yet
end $$;

select cron.schedule(
  'announcement_image_cleanup',
  '15 4 * * *',
  $$ select public.invoke_edge_function('announcement-image-cleanup'); $$
);
