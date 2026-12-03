-- Fixes from the security audit of 2026-12-02.
--
-- 1. Storage: the dashboard-made policies on storage.objects allowed every role, also anon (the
--    public API key in the app), to upload, overwrite and delete any file in the user, drink and
--    challenge buckets. They are replaced by policies that match what the app does:
--      user      <user id>/<file>        own folder only
--      drink     avatars/<uuid>.jpg      drinks.edit
--      challenge <challenge id>/<file>   members of the challenge's group; overwrite own files only
--    Files stay publicly readable through their public URLs (public buckets).
-- 2. public."user": anyone can sign up, and every signed-in account could read all user rows
--    (incl. e-mail addresses). Now members of a group (user/admin) and users with a direct grant
--    see everyone; trials see the people of their groups (like guests); everyone else sees only
--    their own row.
-- 3. Attendance: AttendingAsTrainer needs event.signup.trainer, and lastUpdate (waiting list
--    order) can no longer be rewritten by clients.
-- 4. games.merge_guest_player (SECURITY DEFINER) gets a fixed search_path.

-- ---------------------------------------------------------------------------
-- 1. Storage
-- ---------------------------------------------------------------------------
do $$
declare
  r record;
begin
  -- Policy names differ per project (made in the dashboard), so drop all of them.
  for r in select policyname from pg_policies where schemaname = 'storage' and tablename = 'objects' loop
    execute format('drop policy %I on storage.objects', r.policyname);
  end loop;
end;
$$;

update storage.buckets
   set allowed_mime_types = array['image/*'], file_size_limit = 5242880
 where id in ('user', 'drink', 'challenge');

create policy "user bucket: own folder read" on storage.objects for select to authenticated
  using (bucket_id = 'user' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "user bucket: own folder insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'user' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "user bucket: own folder update" on storage.objects for update to authenticated
  using (bucket_id = 'user' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'user' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "user bucket: own folder delete" on storage.objects for delete to authenticated
  using (bucket_id = 'user' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "drink bucket: drinks.edit read" on storage.objects for select to authenticated
  using (bucket_id = 'drink' and (select public.authorize('drinks.edit')));
create policy "drink bucket: drinks.edit insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'drink' and (select public.authorize('drinks.edit')));
create policy "drink bucket: drinks.edit update" on storage.objects for update to authenticated
  using (bucket_id = 'drink' and (select public.authorize('drinks.edit')))
  with check (bucket_id = 'drink' and (select public.authorize('drinks.edit')));
create policy "drink bucket: drinks.edit delete" on storage.objects for delete to authenticated
  using (bucket_id = 'drink' and (select public.authorize('drinks.edit')));

create policy "challenge bucket: own files read" on storage.objects for select to authenticated
  using (bucket_id = 'challenge' and owner_id = (select auth.uid())::text);
-- objects.name is qualified: public.challenge has a name column too.
create policy "challenge bucket: members insert" on storage.objects for insert to authenticated
  with check (
    bucket_id = 'challenge'
    and exists (
      select 1 from public.challenge c
      where c.id::text = (storage.foldername(objects.name))[1]
        and public.is_full_member_of_group(c."group")
    )
  );
create policy "challenge bucket: own files update" on storage.objects for update to authenticated
  using (bucket_id = 'challenge' and owner_id = (select auth.uid())::text)
  with check (
    bucket_id = 'challenge'
    and exists (
      select 1 from public.challenge c
      where c.id::text = (storage.foldername(objects.name))[1]
        and public.is_full_member_of_group(c."group")
    )
  );

-- ---------------------------------------------------------------------------
-- 2. public."user": no user list for strangers
-- ---------------------------------------------------------------------------
drop policy if exists user_select_authenticated on public."user";
create policy user_select_members on public."user" for select to authenticated
using (
  id = (select auth.uid())
  or (select exists (
        select 1 from public.group_user_mapping gum
        where gum."user" = (select auth.uid())
          and gum.role in ('user'::public."GroupRole", 'admin'::public."GroupRole")))
  or exists (
        select 1
        from public.group_user_mapping mine
        join public.group_user_mapping theirs on theirs."group" = mine."group"
        where mine."user" = (select auth.uid())
          and mine.role = 'trial'::public."GroupRole"
          and theirs."user" = "user".id)
  -- Anyone an admin gave a direct grant (drinks, grants, user admins, ...), also without a group.
  or (select exists (select 1 from public.user_direct_grants udg where udg."user" = (select auth.uid())))
);

-- ---------------------------------------------------------------------------
-- 3. Attendance: trainer permission and waiting list order
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.enforce_attendance_capacity()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_cap   numeric;
  v_count integer;
  v_is_trial boolean;
  v_group uuid;
  v_limit integer;
  v_open boolean;
BEGIN
  -- Trusted system/admin writes (service role) are not clamped.
  IF coalesce(auth.role(), '') = 'service_role' THEN
    RETURN NEW;
  END IF;

  -- Signing yourself up as trainer needs event.signup.trainer (the button is only shown with it).
  -- Trainer seats are not clamped and skip the trial rules, so without this check anyone could
  -- jump a full event or a trial could bypass their limits. Attendee managers may set it for others.
  IF NEW.state = 'AttendingAsTrainer'
     AND (TG_OP = 'INSERT' OR OLD.state IS DISTINCT FROM NEW.state)
     AND NEW."user" = auth.uid()
     AND NOT coalesce(public.authorize('event.signup.trainer'), false)
     AND NOT coalesce(public.authorize('event.manage.attendees'), false) THEN
    RAISE EXCEPTION 'forbidden: missing permission event.signup.trainer' USING errcode = '42501';
  END IF;

  IF NEW.state IN ('Attending','AttendingAsTrial','Waiting','WaitingAsTrial') THEN
    -- Serialize concurrent writes for this event so the capacity count below is atomic.
    PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('attendance:' || NEW.event::text)::bigint);

    -- Trial-role members are always on the trial states (prevents taking a regular seat directly).
    SELECT e."group", gum.trial_event_limit, true, e.trials_open
    INTO v_group, v_limit, v_is_trial, v_open
    FROM public.events e
    JOIN public.group_user_mapping gum ON gum."group" = e."group"
    WHERE e.id = NEW.event AND gum."user" = NEW."user" AND gum."role" = 'trial';
    v_is_trial := coalesce(v_is_trial, false);

    IF v_is_trial THEN
      NEW.state := CASE WHEN NEW.state IN ('Attending','AttendingAsTrial')
                        THEN 'AttendingAsTrial'::public."EventAttendance"
                        ELSE 'WaitingAsTrial'::public."EventAttendance" END;

      IF NOT v_open THEN
        RAISE EXCEPTION 'event is not open for trials'
          USING errcode = 'P0001', hint = 'trial_event_closed';
      END IF;

      -- A new sign-up uses one training; moving between attending and waiting does not.
      IF v_limit IS NOT NULL
         AND (TG_OP = 'INSERT' OR OLD.state NOT IN ('AttendingAsTrial','WaitingAsTrial'))
         AND public.trial_events_used(NEW."user", v_group, NEW.event) >= v_limit THEN
        RAISE EXCEPTION 'trial event limit reached (%)', v_limit
          USING errcode = 'P0001', hint = 'trial_event_limit_reached';
      END IF;
    END IF;

    -- Capacity clamp for the matching pool (own row excluded so re-confirming keeps the seat).
    IF NEW.state = 'Attending' THEN
      SELECT "maxAttendees" INTO v_cap FROM public.events WHERE id = NEW.event;
    ELSIF NEW.state = 'AttendingAsTrial' THEN
      SELECT max_trial_attendees INTO v_cap FROM public.events WHERE id = NEW.event;
    ELSE
      v_cap := NULL;  -- already a waiting state, nothing to clamp
    END IF;

    IF v_cap IS NOT NULL THEN
      SELECT COUNT(*) INTO v_count
      FROM public.event_attendance_user_mapping
      WHERE event = NEW.event AND state = NEW.state AND "user" <> NEW."user";

      IF v_count >= v_cap THEN
        NEW.state := CASE WHEN NEW.state = 'AttendingAsTrial'
                          THEN 'WaitingAsTrial'::public."EventAttendance"
                          ELSE 'Waiting'::public."EventAttendance" END;
      END IF;
    END IF;
  END IF;

  -- Keep FIFO ordering meaningful.
  IF TG_OP = 'INSERT' OR NEW.state IS DISTINCT FROM OLD.state THEN
    NEW."lastUpdate" := now();
  ELSE
    -- lastUpdate is the waiting list position: clients cannot backdate it to jump the queue.
    NEW."lastUpdate" := OLD."lastUpdate";
  END IF;

  RETURN NEW;
END;
$function$;

-- ---------------------------------------------------------------------------
-- 4. Fixed search_path for the last SECURITY DEFINER function without one
-- ---------------------------------------------------------------------------
alter function games.merge_guest_player(uuid, uuid) set search_path = '';
