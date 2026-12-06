-- Coach page (/coaching, feature "coaching"): coaches take trainings with one tap.
--
-- Trainings of a visible, public subgroup are already visible to members of its parent group
-- (20261113120000). A coach, i.e. a parent-group member with event.signup.trainer, may now also
-- answer for themselves on those trainings as trainer, or take it back (Declined / Unanswered),
-- without joining the subgroup. Every other answer still needs membership of the event's group.

INSERT INTO public.features(name, description)
VALUES ('coaching', 'Trainereinsätze: Trainings als Trainer:in übernehmen')
ON CONFLICT (name) DO NOTHING;

CREATE OR REPLACE FUNCTION public.is_coach_of_event(p_event uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE
 SECURITY DEFINER
 SET search_path TO ''
AS $$
  SELECT public.is_parent_member_of_event(p_event)
     AND coalesce(public.authorize('event.signup.trainer'), false);
$$;

REVOKE ALL ON FUNCTION public.is_coach_of_event(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.is_coach_of_event(uuid) TO authenticated;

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
  -- 1) Actor muss Mitglied der Event-Gruppe sein (oder Trainer:in über die Elterngruppe, siehe unten)
  SELECT EXISTS (
    SELECT 1
    FROM public.events e
    JOIN public.group_user_mapping gum ON gum."group" = e."group"
    WHERE e.id = p_event
      AND gum."user" = auth.uid()
  ) INTO v_is_member;

  -- A coach of a visible subgroup (member of its parent group with event.signup.trainer) may answer
  -- for themselves as trainer, or take it back, without being a member of the subgroup.
  IF NOT v_is_member
     AND NOT (p_user = auth.uid()
              AND p_state IN ('AttendingAsTrainer', 'Declined', 'Unanswered')
              AND public.is_coach_of_event(p_event)) THEN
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

-- The same rule for direct writes (update_attendance runs with the caller's rights).
DROP POLICY IF EXISTS attendance_insert_self_or_manager ON public.event_attendance_user_mapping;
CREATE POLICY attendance_insert_self_or_manager ON public.event_attendance_user_mapping
  FOR INSERT TO authenticated
  WITH CHECK (
    (
      (("user" = (SELECT auth.uid()) OR public.authorize('event.manage.attendees')) AND public.is_member_of_event(event))
      OR ("user" = (SELECT auth.uid()) AND state IN ('AttendingAsTrainer', 'Declined', 'Unanswered') AND public.is_coach_of_event(event))
    )
    AND EXISTS (
      SELECT 1 FROM public.events e
      WHERE e.id = event AND e."startingDateTime" > now() AND e."isCancelled" = false
    )
  );

DROP POLICY IF EXISTS attendance_update_self_or_manager ON public.event_attendance_user_mapping;
CREATE POLICY attendance_update_self_or_manager ON public.event_attendance_user_mapping
  FOR UPDATE TO authenticated
  USING (
    (
      (("user" = (SELECT auth.uid()) OR public.authorize('event.manage.attendees')) AND public.is_member_of_event(event))
      OR ("user" = (SELECT auth.uid()) AND public.is_coach_of_event(event))
    )
    AND EXISTS (
      SELECT 1 FROM public.events e
      WHERE e.id = event AND e."startingDateTime" > now() AND e."isCancelled" = false
    )
  )
  WITH CHECK (
    (
      (("user" = (SELECT auth.uid()) OR public.authorize('event.manage.attendees')) AND public.is_member_of_event(event))
      OR ("user" = (SELECT auth.uid()) AND state IN ('AttendingAsTrainer', 'Declined', 'Unanswered') AND public.is_coach_of_event(event))
    )
    AND EXISTS (
      SELECT 1 FROM public.events e
      WHERE e.id = event AND e."startingDateTime" > now() AND e."isCancelled" = false
    )
  );
