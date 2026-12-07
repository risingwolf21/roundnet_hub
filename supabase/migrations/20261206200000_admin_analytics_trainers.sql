-- Admin analysis: how many trainings each person gave as trainer, and how many trainings had no trainer.
-- Counts past, not cancelled events. p_group limits it to one group and its subgroups (null = all groups).

CREATE FUNCTION public.admin_analytics_trainer_ranking(p_start timestamptz, p_end timestamptz, p_group uuid DEFAULT NULL)
RETURNS TABLE(user_id uuid, user_name text, trainer_count bigint, last_trained timestamptz)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NOT coalesce(public.authorize('admin.analytics.view'), false) THEN
    RAISE EXCEPTION 'forbidden' USING errcode = '42501';
  END IF;
  RETURN QUERY
  SELECT u.id, u.name, count(*), max(e."startingDateTime")
  FROM public.event_attendance_user_mapping ea
  JOIN public.events e ON e.id = ea.event
  JOIN public.event_group g ON g.id = e."group"
  JOIN public."user" u ON u.id = ea."user"
  WHERE ea.state = 'AttendingAsTrainer'
    AND e."isCancelled" = false
    AND e."startingDateTime" BETWEEN p_start AND p_end
    AND e."startingDateTime" < now()
    AND (p_group IS NULL OR g.id = p_group OR g.parent_group = p_group)
  GROUP BY u.id, u.name
  ORDER BY count(*) DESC, u.name;
END;
$$;

CREATE FUNCTION public.admin_analytics_trainings_without_trainer(p_start timestamptz, p_end timestamptz, p_group uuid DEFAULT NULL)
RETURNS bigint
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NOT coalesce(public.authorize('admin.analytics.view'), false) THEN
    RAISE EXCEPTION 'forbidden' USING errcode = '42501';
  END IF;
  RETURN (
    SELECT count(*)
    FROM public.events e
    JOIN public.event_group g ON g.id = e."group"
    WHERE e."isCancelled" = false
      AND e."startingDateTime" BETWEEN p_start AND p_end
      AND e."startingDateTime" < now()
      AND (p_group IS NULL OR g.id = p_group OR g.parent_group = p_group)
      AND NOT EXISTS (
        SELECT 1 FROM public.event_attendance_user_mapping ea
        WHERE ea.event = e.id AND ea.state = 'AttendingAsTrainer'
      )
  );
END;
$$;

REVOKE ALL ON FUNCTION public.admin_analytics_trainer_ranking(timestamptz, timestamptz, uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.admin_analytics_trainer_ranking(timestamptz, timestamptz, uuid) TO authenticated;
REVOKE ALL ON FUNCTION public.admin_analytics_trainings_without_trainer(timestamptz, timestamptz, uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.admin_analytics_trainings_without_trainer(timestamptz, timestamptz, uuid) TO authenticated;
