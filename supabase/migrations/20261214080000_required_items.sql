-- Items are no longer Karlsruhe hall keys only (plan: docs/plans/required-items/plan.md).
--  * events and series name the real items they need (required_items, any one of them is enough),
--    mapped from the old hall type: every item of that hall type.
--  * events_user_view says whether someone holding a needed item attends.
--  * items lose the fixed hall type (ItemType) and the group; items.update.holder gates handovers.

-- 1) Events and series: needed items as item ids.
alter table public.events add column required_items bigint[] not null default '{}';
alter table public.event_series add column required_items bigint[] not null default '{}';

update public.events e
   set required_items = array(select i.id from public.items i where i.type = e.required_item order by i.id)
 where e.required_item is not null;
update public.event_series s
   set required_items = array(select i.id from public.items i where i.type = s.required_item order by i.id)
 where s.required_item is not null;

-- 2) Functions and the view that copied required_item.
drop view public.events_user_view;
drop function public.create_next_occurrences_candidates(timestamptz, interval);

CREATE OR REPLACE FUNCTION public.create_next_occurrences_candidates(p_run_at timestamp with time zone, p_horizon interval)
 RETURNS TABLE(key text, group_id uuid, title text, description text, recurrence public."EventRecurrence", "startingDateTime" timestamp with time zone, "endDateTime" timestamp with time zone, place text, "answerDeadline" timestamp with time zone, "maxAttendees" numeric, "recurrenceEnd" timestamp with time zone, items_enabled boolean, constellations_enabled boolean, required_items bigint[])
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions', 'pg_temp'
AS $function$
DECLARE
  -- Club-local timezone. Recurrence advances in this zone's wall-clock time so
  -- training times stay fixed (e.g. 19:00) across the DST switch.
  v_tz text := 'Europe/Berlin';
BEGIN
  RETURN QUERY
  WITH
  params AS (
    SELECT p_run_at AS run_at, p_run_at + p_horizon AS hz
  ),

  -- pro key die NEUESTE Instanz als Vorlage (deterministisch via ORDER BY)
  base AS (
    SELECT DISTINCT ON (e."key")
           e."key",
           e."group",
           e.title, e.description, e.place,
           e.recurrence,
           e."answerDeadline", e."maxAttendees", e."recurrenceEnd",
           e.items_enabled, e.constellations_enabled, e.required_items,
           e."startingDateTime" AS base_start,
           (e."endDateTime" - e."startingDateTime") AS dur,
           (e."answerDeadline" - e."startingDateTime") AS answer_offset
    FROM public.events e
    WHERE e.recurrence <> 'None'::"EventRecurrence"
    ORDER BY e."key", e."startingDateTime" DESC, e.id DESC
  ),

  expanded AS (
    SELECT b.*,
           CASE b.recurrence
             WHEN 'Weekly'      THEN INTERVAL '7 days'
             WHEN 'Fortnightly' THEN INTERVAL '14 days'
           END AS step
    FROM base b
  ),

  -- erster neuer Slot NACH der Basis, berechnet in LOKALER Zeit (DST-sicher)
  seeds AS (
    SELECT x.*,
           (x.base_start AT TIME ZONE v_tz) + x.step AS ns_local
    FROM expanded x
  ),

  -- wenn der erste Slot bereits hinter dem Horizont liegt: Serie überspringen
  seeds_clamped AS (
    SELECT s.*
    FROM seeds s
    CROSS JOIN params p
    WHERE (s.ns_local AT TIME ZONE v_tz) <= p.hz
  ),

  -- alle Slots von ns bis Horizon (inkl.), zusätzlich recurrenceEnd respektieren.
  -- Die Slots werden in lokaler Wanduhrzeit erzeugt und danach je Slot in einen
  -- Zeitpunkt (timestamptz) zurückgewandelt -> die Ortszeit bleibt konstant.
  candidates AS (
    SELECT
      h."key",
      h."group",
      h.title,
      h.description,
      h.place,
      h.recurrence,
      CASE WHEN h.answer_offset IS NULL THEN NULL
           ELSE (g.gs + h.answer_offset)
      END AS "answerDeadline",
      h."maxAttendees",
      h."recurrenceEnd",
      h.items_enabled,
      h.constellations_enabled,
      h.required_items,
      g.gs AS "startingDateTime",
      (g.gs + h.dur) AS "endDateTime"
    FROM seeds_clamped h
    CROSS JOIN params p
    CROSS JOIN LATERAL generate_series(
                 h.ns_local,
                 (p.hz AT TIME ZONE v_tz),
                 h.step
               ) AS gs_local
    CROSS JOIN LATERAL (SELECT (gs_local AT TIME ZONE v_tz) AS gs) g
    WHERE (h."recurrenceEnd" IS NULL OR g.gs <= h."recurrenceEnd")
      AND g.gs > p.run_at             -- Startet nach p_run_at
      AND (g.gs + h.dur) > p.run_at   -- Endet nach p_run_at
  ),

  -- nur Events vorschlagen, die noch nicht existieren (key + starting)
  to_insert AS (
    SELECT c.*
    FROM candidates c
    LEFT JOIN public.events e
      ON e."key" = c."key"
     AND e."startingDateTime" = c."startingDateTime"
    WHERE e.id IS NULL
  )
  SELECT
    t."key",
    t."group",
    t.title,
    t.description,
    t.recurrence,
    t."startingDateTime",
    t."endDateTime",
    t.place,
    t."answerDeadline",
    t."maxAttendees",
    t."recurrenceEnd",
    t.items_enabled,
    t.constellations_enabled,
    t.required_items
  FROM to_insert t
  ORDER BY t."key", t."startingDateTime";
END;$function$
;

revoke all on function public.create_next_occurrences_candidates(timestamptz, interval) from public, anon, authenticated;
grant execute on function public.create_next_occurrences_candidates(timestamptz, interval) to service_role;

CREATE OR REPLACE FUNCTION private.create_next_occurrences(p_run_at timestamp with time zone, p_horizon interval)
 RETURNS SETOF events
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions', 'pg_temp'
AS $function$
BEGIN
  /*
    Insertet genau die Kandidaten, die create_next_occurrences_candidates(..)
    liefern würde. Duplikate werden durch ON CONFLICT verhindert.
    Gibt die tatsächlich NEU eingefügten Events zurück.
  */

  RETURN QUERY
  WITH cand AS (
    SELECT
      c."key",
      c.group_id,
      c.title,
      c.description,
      c.recurrence,
      c."startingDateTime",
      c."endDateTime",
      c.place,
      c."answerDeadline",
      c."maxAttendees",
      c."recurrenceEnd",
      c.items_enabled,
      c.constellations_enabled,
      c.required_items
    FROM public.create_next_occurrences_candidates(p_run_at, p_horizon) AS c
  ),
  ins AS (
    INSERT INTO public.events (
      "key",
      "group",
      title,
      description,
      recurrence,
      "startingDateTime",
      "endDateTime",
      place,
      "answerDeadline",
      "maxAttendees",
      "recurrenceEnd",
      items_enabled,
      constellations_enabled,
      required_items
    )
    SELECT
      "key",
      group_id,
      title,
      description,
      recurrence,
      "startingDateTime",
      "endDateTime",
      place,
      "answerDeadline",
      "maxAttendees",
      "recurrenceEnd",
      items_enabled,
      constellations_enabled,
      required_items
    FROM cand
    ON CONFLICT ("key","startingDateTime") DO NOTHING
    RETURNING *
  )
  SELECT * FROM ins;
END;
$function$;

create or replace function public.apply_series_occurrences(p_series_id uuid, p_slots jsonb, p_mode text default 'sync')
 returns jsonb
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare
  s          public.event_series%rowtype;
  slot       jsonb;
  v_item     jsonb;
  v_existing public.events%rowtype;
  v_date     date;
  v_start    timestamptz;
  v_end      timestamptz;
  v_meeting  timestamptz;
  v_deadline timestamptz;
  v_answer_start timestamptz;
  v_new_id   uuid;
  v_creator  uuid;
  v_dates    date[];
  v_inserted int := 0;
  v_updated  int := 0;
  v_cancelled int := 0;
  v_deleted  int := 0;
begin
  select * into s from public.event_series where id = p_series_id;
  if not found then
    raise exception 'unknown event_series %', p_series_id using errcode = '22023';
  end if;

  v_creator := coalesce(s.created_by, (select auth.uid()));

  select coalesce(array_agg((e->>'occurrence_date')::date), array[]::date[])
    into v_dates
  from jsonb_array_elements(coalesce(p_slots, '[]'::jsonb)) e;

  -- ---- upsert each slot ------------------------------------------------
  for slot in select * from jsonb_array_elements(coalesce(p_slots, '[]'::jsonb))
  loop
    v_date     := (slot->>'occurrence_date')::date;
    v_start    := (slot->>'starting')::timestamptz;
    v_end      := (slot->>'ending')::timestamptz;
    v_meeting  := nullif(slot->>'meeting','')::timestamptz;
    v_deadline := nullif(slot->>'deadline','')::timestamptz;
    v_answer_start := nullif(slot->>'answer_start','')::timestamptz;

    select * into v_existing
    from public.events
    where series_id = p_series_id and occurrence_date = v_date
    order by "startingDateTime"
    limit 1;

    if not found then
      -- brand-new occurrence
      insert into public.events(
        "key","group",series_id,occurrence_date,title,description,place,
        "startingDateTime","endDateTime","meetingDateTime","answerDeadline","answerStart",
        recurrence,"recurrenceEnd","maxAttendees",max_trial_attendees,required_items,
        items_enabled,constellations_enabled,reminder_before
      ) values (
        s.key, s."group", s.id, v_date, s.title, s.description, s.place,
        v_start, v_end, v_meeting, v_deadline, v_answer_start,
        s.recurrence, s.until, s.max_attendees, s.max_trial_attendees, s.required_items,
        s.items_enabled, s.constellations_enabled, s.reminder_before
      )
      on conflict ("key","startingDateTime") do nothing
      returning id into v_new_id;

      if v_new_id is not null then
        v_inserted := v_inserted + 1;

        -- materialize the bring-items template (only when we can attribute a creator)
        if s.items_enabled and v_creator is not null and jsonb_typeof(s.items_template) = 'array' then
          for v_item in select * from jsonb_array_elements(s.items_template)
          loop
            insert into public.event_bring_items(event,name,unit,required_qty,notes,sort_order,created_by)
            values (
              v_new_id,
              v_item->>'name',
              coalesce(nullif(v_item->>'unit',''),'Stk'),
              coalesce((v_item->>'required_qty')::numeric, 0),
              nullif(v_item->>'notes',''),
              coalesce((v_item->>'sort_order')::int, 0),
              v_creator
            );
          end loop;
        end if;
      end if;

    elsif p_mode = 'sync'
          and v_existing."startingDateTime" > now()
          and v_existing.detached = false
          and v_existing."key" = s.key
          and v_existing."isCancelled" = false then
      -- update the future, series-managed occurrence in place (id preserved)
      update public.events
      set title               = s.title,
          description         = s.description,
          place               = s.place,
          "startingDateTime"  = v_start,
          "endDateTime"       = v_end,
          "meetingDateTime"   = v_meeting,
          "answerDeadline"    = v_deadline,
          "answerStart"       = v_answer_start,
          recurrence          = s.recurrence,
          "recurrenceEnd"     = s.until,
          "maxAttendees"      = s.max_attendees,
          max_trial_attendees = s.max_trial_attendees,
          required_items       = s.required_items,
          items_enabled       = s.items_enabled,
          constellations_enabled = s.constellations_enabled,
          reminder_before     = s.reminder_before
      where id = v_existing.id;
      v_updated := v_updated + 1;
    end if;
    -- past or detached occurrences are left untouched
  end loop;

  -- ---- prune future occurrences the rule no longer produces (sync only) ----
  if p_mode = 'sync' then
  for v_existing in
    select * from public.events
    where series_id = p_series_id
      and detached = false
      and "key" = s.key
      and "isCancelled" = false
      and "startingDateTime" > now()
      and not (occurrence_date = any(v_dates))
  loop
    if exists (select 1 from public.event_attendance_user_mapping where event = v_existing.id)
       or exists (select 1 from public.event_bring_pledges where event = v_existing.id)
       or exists (select 1 from games.match where event = v_existing.id) then
      update public.events set "isCancelled" = true where id = v_existing.id;
      v_cancelled := v_cancelled + 1;
    else
      delete from public.events where id = v_existing.id;
      v_deleted := v_deleted + 1;
    end if;
  end loop;
  end if;

  return jsonb_build_object(
    'inserted', v_inserted, 'updated', v_updated,
    'cancelled', v_cancelled, 'deleted', v_deleted
  );
end;
$function$;

create or replace function public.insert_event_with_bring_items(p_event jsonb, p_items jsonb)
 returns table(event_id uuid, inserted_item_ids uuid[])
 language plpgsql
as $function$DECLARE
  v_event_id uuid;
  v_item_id uuid;
  v_ids uuid[] := ARRAY[]::uuid[];
  v_item jsonb;
  allowed_event_keys text[] := ARRAY[
    'id','title','description','startingDateTime','endDateTime','meetingDateTime','key','group',
    'items_enabled','recurrence','recurrenceEnd','created_at','isCancelled','place','answerDeadline', 'answerStart', 'max_trial_attendees', 'trials_open', 'needs_trainer', 'items_enabled',
    'maxAttendees','required_items','constellations_enabled'
  ];
  allowed_item_keys text[] := ARRAY[
    'name','unit','required_qty','notes','sort_order'
  ];
  key text;
BEGIN
  -- Basic validation: p_event must be an object
  IF p_event IS NULL OR jsonb_typeof(p_event) <> 'object' THEN
    RAISE EXCEPTION 'p_event must be a JSON object';
  END IF;

  -- Validate no unknown keys in p_event
  FOR key IN SELECT jsonb_object_keys(p_event)
  LOOP
    IF NOT (key = ANY (allowed_event_keys)) THEN
      RAISE EXCEPTION 'Unknown event field: %', key;
    END IF;
  END LOOP;

  -- Validate types/casts for some known fields (raise helpful errors)
  IF p_event ? 'id' THEN
    BEGIN
      PERFORM (p_event ->> 'id')::uuid;
    EXCEPTION WHEN others THEN
      RAISE EXCEPTION 'Invalid uuid for event.id: %', p_event ->> 'id';
    END;
  END IF;

  IF p_event ? 'startingDateTime' THEN
    BEGIN
      PERFORM (p_event ->> 'startingDateTime')::timestamptz;
    EXCEPTION WHEN others THEN
      RAISE EXCEPTION 'Invalid timestamptz for event.startingDateTime: %', p_event ->> 'startingDateTime';
    END;
  END IF;

  IF p_event ? 'endDateTime' THEN
    BEGIN
      PERFORM (p_event ->> 'endDateTime')::timestamptz;
    EXCEPTION WHEN others THEN
      RAISE EXCEPTION 'Invalid timestamptz for event.endDateTime: %', p_event ->> 'endDateTime';
    END;
  END IF;

  IF p_event ? 'items_enabled' THEN
    BEGIN
      PERFORM (p_event ->> 'items_enabled')::boolean;
    EXCEPTION WHEN others THEN
      RAISE EXCEPTION 'Invalid boolean for event.items_enabled: %', p_event ->> 'items_enabled';
    END;
  END IF;

  IF p_event ? 'created_at' THEN
    BEGIN
      PERFORM (p_event ->> 'created_at')::timestamptz;
    EXCEPTION WHEN others THEN
      RAISE EXCEPTION 'Invalid timestamptz for event.created_at: %', p_event ->> 'created_at';
    END;
  END IF;

  IF p_event ? 'isCancelled' THEN
    BEGIN
      PERFORM (p_event ->> 'isCancelled')::boolean;
    EXCEPTION WHEN others THEN
      RAISE EXCEPTION 'Invalid boolean for event.isCancelled: %', p_event ->> 'isCancelled';
    END;
  END IF;

  IF p_event ? 'maxAttendees' THEN
    BEGIN
      PERFORM (p_event ->> 'maxAttendees')::numeric;
    EXCEPTION WHEN others THEN
      RAISE EXCEPTION 'Invalid numeric for event.maxAttendees: %', p_event ->> 'maxAttendees';
    END;
  END IF;

  -- Ensure event id
  IF p_event ? 'id' THEN
    v_event_id := (p_event ->> 'id')::uuid;
  ELSE
    v_event_id := gen_random_uuid();
  END IF;

  -- Insert event (explicit columns)
  INSERT INTO public.events (
    id,
    title,
    description,
    "startingDateTime",
    "endDateTime",
    "meetingDateTime",
    "key",
    "group",
    items_enabled,
    recurrence,
    "recurrenceEnd",
    created_at,
    "isCancelled",
    place,
    "answerDeadline",
    "answerStart",
    "maxAttendees",
    max_trial_attendees,
    trials_open,
    needs_trainer,
    required_items,
    constellations_enabled
  )
  VALUES (
    v_event_id,
    NULLIF(p_event ->> 'title', ''),
    NULLIF(p_event ->> 'description', ''),
    CASE WHEN p_event ? 'startingDateTime' THEN (p_event ->> 'startingDateTime')::timestamptz ELSE NULL END,
    CASE WHEN p_event ? 'endDateTime' THEN (p_event ->> 'endDateTime')::timestamptz ELSE NULL END,
    CASE WHEN p_event ? 'meetingDateTime' THEN (p_event ->> 'meetingDateTime')::timestamptz ELSE NULL END,
    COALESCE(NULLIF(p_event ->> 'key', ''), gen_random_uuid()::text),
    CASE WHEN p_event ? 'group' THEN (p_event ->> 'group')::uuid ELSE NULL END,
    CASE WHEN p_event ? 'items_enabled' THEN (p_event ->> 'items_enabled')::boolean ELSE FALSE END,
    CASE WHEN p_event ? 'recurrence' THEN (p_event ->> 'recurrence')::"EventRecurrence" ELSE 'None'::"EventRecurrence" END,
    CASE WHEN p_event ? 'recurrenceEnd' THEN (p_event ->> 'recurrenceEnd')::timestamptz ELSE NULL END,
    CASE WHEN p_event ? 'created_at' THEN (p_event ->> 'created_at')::timestamptz ELSE now()::timestamptz END,
    CASE WHEN p_event ? 'isCancelled' THEN (p_event ->> 'isCancelled')::boolean ELSE FALSE END,
    NULLIF(p_event ->> 'place', ''),
    CASE WHEN p_event ? 'answerDeadline' THEN (p_event ->> 'answerDeadline')::timestamptz ELSE NULL END,
    CASE WHEN p_event ? 'answerStart' THEN (p_event ->> 'answerStart')::timestamptz ELSE NULL END,
    CASE WHEN p_event ? 'maxAttendees' THEN (p_event ->> 'maxAttendees')::numeric ELSE NULL END,
    CASE WHEN p_event ? 'max_trial_attendees' THEN (p_event ->> 'max_trial_attendees')::numeric ELSE NULL END,
    CASE WHEN p_event ? 'trials_open' THEN (p_event ->> 'trials_open')::boolean ELSE FALSE END,
    CASE WHEN p_event ? 'needs_trainer' THEN (p_event ->> 'needs_trainer')::boolean ELSE TRUE END,
    CASE WHEN jsonb_typeof(p_event -> 'required_items') = 'array' THEN ARRAY(SELECT jsonb_array_elements_text(p_event -> 'required_items')::bigint) ELSE '{}'::bigint[] END,
    CASE WHEN p_event ? 'constellations_enabled' THEN (p_event ->> 'constellations_enabled')::boolean ELSE FALSE END
  );

  -- Validate and insert items if provided
  IF p_items IS NOT NULL THEN
    IF jsonb_typeof(p_items) <> 'array' THEN
      RAISE EXCEPTION 'p_items must be a JSON array or null';
    END IF;

    FOR v_item IN SELECT * FROM jsonb_array_elements(p_items)
    LOOP
      -- ensure object
      IF jsonb_typeof(v_item) <> 'object' THEN
        RAISE EXCEPTION 'Each item must be a JSON object';
      END IF;

      -- unknown keys check
      FOR key IN SELECT jsonb_object_keys(v_item)
      LOOP
        IF NOT (key = ANY (allowed_item_keys)) THEN
          RAISE EXCEPTION 'Unknown item field: %', key;
        END IF;
      END LOOP;

      IF v_item ? 'required_qty' THEN
        BEGIN
          PERFORM (p_event ->> 'required_qty')::numeric;
        EXCEPTION WHEN others THEN
          RAISE EXCEPTION 'Invalid numeric for item.required_qty: %', p_event ->> 'required_qty';
        END;
      END IF;

      IF v_item ? 'sort_order' THEN
        BEGIN
          PERFORM (p_event ->> 'sort_order')::int;
        EXCEPTION WHEN others THEN
          RAISE EXCEPTION 'Invalid int for item.sort_order: %', p_event ->> 'sort_order';
        END;
      END IF;

      -- perform insert
      INSERT INTO public.event_bring_items (
        event,
        name,
        unit,
        required_qty,
        notes,
        sort_order,
        created_by,
        created_at
      )
      VALUES (
        v_event_id,
        NULLIF(v_item ->> 'name', ''),
        COALESCE(NULLIF(v_item ->> 'unit', ''), 'Stk'),
        CASE WHEN v_item ? 'required_qty' THEN (v_item ->> 'required_qty')::numeric ELSE 0 END,
        NULLIF(v_item ->> 'notes', ''),
        CASE WHEN v_item ? 'sort_order' THEN (v_item ->> 'sort_order')::int ELSE 0 END,
        (select auth.uid()),
        now()
      )
      RETURNING id INTO v_item_id;

      v_ids := array_append(v_ids, v_item_id);
    END LOOP;
  END IF;

  -- Return inserted ids
  event_id := v_event_id;
  inserted_item_ids := v_ids;
  RETURN NEXT;
END;$function$;

-- CREATE OR REPLACE drops the function's settings: keep 20261203120000's search_path.
alter function public.insert_event_with_bring_items(jsonb, jsonb) set search_path = public;

alter table public.events drop column required_item;
alter table public.event_series drop column required_item;

create or replace view public.events_user_view with (security_invoker=on) as
  select e.id,
    e.created_at,
    e.title,
    e.description,
    e."meetingDateTime",
    e."startingDateTime",
    e."endDateTime",
    e.key,
    e."isCancelled",
    e.place,
    e."group",
    e.recurrence,
    e."answerDeadline",
    e."recurrenceEnd",
    e."maxAttendees",
    e.max_trial_attendees,
    e.required_items,
    e.constellations_enabled,
    eaus.state as user_state,
    gus.role as user_group_role,
    (select count(*) from public.event_attendance_user_mapping ea
      where ea.event = e.id and ea.state = 'Attending'::public."EventAttendance") as attending_count,
    (select count(*) from public.event_attendance_user_mapping ea
      where ea.event = e.id and ea.state = 'Declined'::public."EventAttendance") as declined_count,
    e."answerStart",
    e.trials_open,
    e.series_id,
    e.needs_trainer,
    -- Does someone who holds one of the needed items attend? NULL when nothing is needed.
    case when cardinality(e.required_items) > 0 then exists (
      select 1 from public.items i
        join public.event_attendance_user_mapping ea on ea."user" = i.current_holder and ea.event = e.id
       where i.id = any (e.required_items)
         and ea.state in ('Attending'::public."EventAttendance", 'AttendingAsTrainer'::public."EventAttendance")
    ) end as required_item_holder_attending
  from public.events e
    left join public.event_attendance_user_mapping eaus
      on e.id = eaus.event and eaus."user" = (select auth.uid())
    left join public.group_user_mapping gus
      on e."group" = gus."group" and gus."user" = (select auth.uid());
grant select on public.events_user_view to anon, authenticated, service_role;

-- 3) Items: no hall type, no group. Everyone signed in (guests stay blocked) sees them.
drop policy items_select_member on public.items;
drop policy items_insert_manage on public.items;
drop policy items_update_manage on public.items;
drop policy item_history_select_member on public.item_history;
drop policy item_history_insert_manage on public.item_history;

create policy items_select_member on public.items for select to authenticated using (true);
create policy items_insert_manage on public.items for insert to authenticated
  with check ((select public.authorize('items.manage')));
create policy items_update_manage on public.items for update to authenticated
  using ((select public.authorize('items.manage'))) with check ((select public.authorize('items.manage')));
create policy item_history_select_member on public.item_history for select to authenticated using (true);
create policy item_history_insert_manage on public.item_history for insert to authenticated
  with check ((select public.authorize('items.manage')));

drop function public.edit_item(bigint, text, text, public."ItemType", uuid, boolean);

create function public.edit_item(
  p_id bigint,
  p_name text default null,
  p_color text default null
)
returns public.items
language plpgsql
security definer
set search_path = ''
as $$
declare
  r public.items;
begin
  if not coalesce(public.authorize('items.manage'), false) then
    raise exception 'missing permission items.manage (user=%)', auth.uid()::text
      using errcode = '42501';
  end if;

  update public.items
     set name         = coalesce(p_name, name),
         color        = coalesce(p_color, color),
         "lastUpdate" = now()
   where id = p_id
  returning * into r;

  if not found then
    raise exception 'item % not found', p_id
      using errcode = '23503';
  end if;

  return r;
end;
$$;

revoke all on function public.edit_item(bigint, text, text) from public, anon;
grant execute on function public.edit_item(bigint, text, text) to authenticated, service_role;

-- Without a group, the permission the app shows the buttons for is the only gate.
create or replace function public.key_handover(p_key_id bigint, p_new_holder uuid)
 returns table(key_id bigint, holder uuid)
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare
  v_old uuid;
begin
  select i."current_holder" into v_old
  from public.items as i
  where i.id = p_key_id
  for update;

  if not found then
    raise exception 'item % not found', p_key_id
      using errcode = '23503',
            detail  = format('key_id=%s new_holder=%s', p_key_id, p_new_holder);
  end if;

  if not coalesce(public.authorize('items.update.holder'), false) then
    raise exception 'missing permission items.update.holder for item %', p_key_id
      using errcode = '42501',
            detail  = format('actor=%s', auth.uid()::text);
  end if;

  perform 1 from public."user" u where u."id" = p_new_holder;
  if not found then
    raise exception 'new holder % not found', p_new_holder
      using errcode = '23503',
            detail  = format('key_id=%s', p_key_id);
  end if;

  if v_old is distinct from p_new_holder then
    update public.items i
       set "current_holder" = p_new_holder,
           "lastUpdate"     = now()
     where i.id = p_key_id;
  end if;

  return query
  select i.id, i."current_holder"
  from public.items i
  where i.id = p_key_id;
end;
$function$;

alter table public.items drop column "group";
alter table public.items drop column "type";
drop type public."ItemType";
