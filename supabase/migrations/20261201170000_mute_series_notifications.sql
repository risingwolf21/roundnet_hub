-- Mute notifications per recurring event series (e.g. "no comments for the Wednesday training").
--
-- A series mute is a normal preference row with scope_type = 'event_series' and scope_id = the
-- series id. Every event push already asks is_topic_enabled_for_user(..., 'event', <event id>),
-- so the resolver now also looks at the event's series. Priority: this event, then its series,
-- then the global setting.

CREATE OR REPLACE FUNCTION notifications.is_topic_enabled_for_user(p_user uuid, p_tenant uuid, p_topic text, p_scope_type text DEFAULT NULL::text, p_scope_id uuid DEFAULT NULL::uuid)
 RETURNS boolean
 LANGUAGE sql
 SET search_path TO ''
AS $function$
  select coalesce((
    select enabled
    from notifications.user_notification_preferences p
    where p."user" = p_user
      and p.tenant  = p_tenant
      and p.topic   = p_topic
      and p.channel = 'webpush'
      and (
           (p.scope_type is null and p_scope_type is null) or
           (p.scope_type = p_scope_type and (p.scope_id is null or p.scope_id = p_scope_id)) or
           (p_scope_type = 'event' and p.scope_type = 'event_series'
             and p.scope_id = (select e.series_id from public.events e where e.id = p_scope_id))
      )
    order by (p.scope_type is null) asc, (p.scope_id is null) asc, (p.scope_type = 'event_series') asc
    limit 1
  ), true);
$function$;

-- The event page needs the series id to show and save the series switch.
-- Same definition as 20261113120000_parent_members_see_subgroup_events, plus series_id at the end.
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
    e.series_id
  from public.events e
    left join public.event_attendance_user_mapping eaus
      on e.id = eaus.event and eaus."user" = (select auth.uid())
    left join public.group_user_mapping gus
      on e."group" = gus."group" and gus."user" = (select auth.uid());
