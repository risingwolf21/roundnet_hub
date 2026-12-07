-- Events that need no trainer (e.g. a Christmas party) can be left out of the coach page
-- (/coaching, "Trainereinsätze"). New column needs_trainer on events and series, default true.
-- A series passes it on to its occurrences like trials_open does (20261109150000_guest_trials).

alter table public.events add column if not exists needs_trainer boolean not null default true;
alter table public.event_series add column if not exists needs_trainer boolean not null default true;

comment on column public.events.needs_trainer is
  'false: the event needs no trainer and is not listed on the coach page.';

-- A new occurrence takes the setting of its series.
create or replace function public.trg_events_needs_trainer_from_series()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.series_id is not null then
    select s.needs_trainer into new.needs_trainer from public.event_series s where s.id = new.series_id;
    new.needs_trainer := coalesce(new.needs_trainer, true);
  end if;
  return new;
end;
$$;

revoke execute on function public.trg_events_needs_trainer_from_series() from public, anon, authenticated;

drop trigger if exists trg_events_needs_trainer_from_series on public.events;
create trigger trg_events_needs_trainer_from_series
  before insert on public.events
  for each row execute function public.trg_events_needs_trainer_from_series();

-- Changing the series changes its coming, series-managed occurrences.
create or replace function public.trg_event_series_sync_needs_trainer()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.events
     set needs_trainer = new.needs_trainer
   where series_id = new.id
     and detached = false
     and "isCancelled" = false
     and "startingDateTime" > now()
     and needs_trainer is distinct from new.needs_trainer;
  return new;
end;
$$;

revoke execute on function public.trg_event_series_sync_needs_trainer() from public, anon, authenticated;

drop trigger if exists trg_event_series_sync_needs_trainer on public.event_series;
create trigger trg_event_series_sync_needs_trainer
  after update of needs_trainer on public.event_series
  for each row
  when (old.needs_trainer is distinct from new.needs_trainer)
  execute function public.trg_event_series_sync_needs_trainer();

-- Single events are created through this function: accept and store needs_trainer
-- (same as 20261110100000_guest_trials_screens plus the column).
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
    'maxAttendees','required_item','constellations_enabled'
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
    required_item,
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
    CASE WHEN p_event ? 'required_item' THEN (p_event ->> 'required_item')::"ItemType" ELSE NULL END,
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

-- events_user_view: same as 20261201170000_mute_series_notifications, plus needs_trainer at the end.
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
    e.required_item,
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
    e.needs_trainer
  from public.events e
    left join public.event_attendance_user_mapping eaus
      on e.id = eaus.event and eaus."user" = (select auth.uid())
    left join public.group_user_mapping gus
      on e."group" = gus."group" and gus."user" = (select auth.uid());
