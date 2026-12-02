-- Admin acceptance is final, also when the event is full.
--
-- Accepting a player from the waiting list or a late request (check button in the attendance
-- tab, event.manage.attendees) went through the same capacity clamp as a self sign-up, so on a
-- full event the player landed on the waiting list again. Now, when an attendee manager sets
-- someone else's answer, the state is not clamped by maxAttendees / max_trial_attendees, so the
-- event can go over its limit. Self sign-ups are clamped as before. Trial users still get the
-- trial states and their training limit.

CREATE OR REPLACE FUNCTION public.update_attendance(p_event uuid, p_user uuid, p_state public."EventAttendance")
 RETURNS SETOF public.event_attendance_user_mapping
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
DECLARE
  v_is_member   boolean;
  v_event_open  boolean;
  v_max         numeric;
  v_max_trial   numeric;
  v_accepted    bigint;
  v_accepted_trial bigint;
  v_is_trial    boolean;
  v_final_state public."EventAttendance";
  v_admin_accept boolean;
BEGIN
  -- 1) Actor muss Mitglied der Event-Gruppe sein
  SELECT EXISTS (
    SELECT 1
    FROM public.events e
    JOIN public.group_user_mapping gum ON gum."group" = e."group"
    WHERE e.id = p_event
      AND gum."user" = auth.uid()
  ) INTO v_is_member;

  IF NOT v_is_member THEN
    RAISE EXCEPTION 'forbidden: not a member of the event''s group' USING ERRCODE = '42501';
  END IF;

  -- 2) Event offen & nicht abgesagt
  SELECT (e."startingDateTime" > now() AND e."isCancelled" = FALSE)
  FROM public.events e
  WHERE e.id = p_event
  INTO v_event_open;

  IF COALESCE(v_event_open, false) = false THEN
    RAISE EXCEPTION 'event closed: cannot change attendance' USING ERRCODE = '22023';
  END IF;

  -- 3) Für andere zu-/absagen nur mit Permission
  IF p_user <> auth.uid() AND NOT public.authorize('event.manage.attendees') THEN
    RAISE EXCEPTION 'forbidden: cannot update other user''s attendance' USING ERRCODE = '42501';
  END IF;

  -- Setting someone else's answer is only possible with event.manage.attendees (checked above).
  -- Such an admin decision is final: it is not clamped to the waiting list when the event is full.
  v_admin_accept := p_user <> auth.uid();

  -- Serialize concurrent signups for the SAME event so the count-then-insert below is atomic
  -- (otherwise two parallel calls could both pass the capacity check and overbook).
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('attendance:' || p_event::text)::bigint);

  -- 4) Kapazität (Accepted zählt) — OHNE die eigene Zeile, sonst würde ein erneutes Zusagen bei
  --    vollem Event den Nutzer auf die Warteliste schieben.
  SELECT e."maxAttendees" INTO v_max FROM public.events e WHERE e.id = p_event;
  SELECT e."max_trial_attendees" INTO v_max_trial FROM public.events e WHERE e.id = p_event;

  SELECT COUNT(*)::bigint
  INTO v_accepted
  FROM public.event_attendance_user_mapping m
  WHERE m.event = p_event
    AND m.state = 'Attending'
    AND m."user" <> p_user;

  SELECT COUNT(*)::bigint
  INTO v_accepted_trial
  FROM public.event_attendance_user_mapping m
  WHERE m.event = p_event
    AND m.state = 'AttendingAsTrial'
    AND m."user" <> p_user;

  -- 5) Ziel-State bestimmen. WICHTIG: Trial-Rolle ZUERST bestimmen, damit ein Trial-Nutzer
  --    gegen die Trial-Kapazität geprüft wird und nicht fälschlich an der (ggf. vollen)
  --    regulären Kapazität scheitert.
  v_is_trial := EXISTS (
    SELECT 1
    FROM public.events e
    JOIN public.group_user_mapping gum ON gum."group" = e."group"
    WHERE e.id = p_event
      AND gum."user" = p_user
      AND gum."role" = 'trial'
  );

  IF p_state = 'Declined' THEN
    v_final_state := 'Declined';

  ELSIF v_is_trial THEN
    -- Trial-Nutzer landen immer in den Trial-Zuständen; Kapazität = max_trial_attendees.
    IF p_state IN ('Attending', 'AttendingAsTrial')
       AND (v_admin_accept OR NOT (v_max_trial IS NOT NULL AND v_accepted_trial >= v_max_trial)) THEN
      v_final_state := 'AttendingAsTrial';
    ELSE
      v_final_state := 'WaitingAsTrial';
    END IF;

  ELSIF p_state = 'Attending' AND NOT v_admin_accept AND v_max IS NOT NULL AND v_accepted >= v_max THEN
    v_final_state := 'Waiting';

  ELSIF p_state = 'AttendingAsTrial' AND NOT v_admin_accept AND v_max_trial IS NOT NULL AND v_accepted_trial >= v_max_trial THEN
    v_final_state := 'WaitingAsTrial';

  ELSE
    v_final_state := p_state;
  END IF;

  -- 6) Upsert — lastUpdate IMMER mitschreiben, damit die Warteschlangen-Reihenfolge (FIFO nach
  --    lastUpdate) den Zeitpunkt des aktuellen Zustandswechsels widerspiegelt.
  RETURN QUERY
  INSERT INTO public.event_attendance_user_mapping("user","event","state","lastUpdate")
  VALUES (p_user, p_event, v_final_state, now())
  ON CONFLICT ("user","event") DO UPDATE
  SET state = EXCLUDED.state,
      "lastUpdate" = now()
  RETURNING *;
END;
$function$;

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
  v_admin_accept boolean;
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

    -- An attendee manager setting someone else's answer accepts them, even past the limit.
    v_admin_accept := NEW."user" <> auth.uid()
                      AND coalesce(public.authorize('event.manage.attendees'), false);

    IF v_cap IS NOT NULL AND NOT coalesce(v_admin_accept, false) THEN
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
