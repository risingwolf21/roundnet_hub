-- The ical function looked the token up first (to answer 404) and then called this function, which checks the
-- token again: two round trips per feed request. An unknown token now raises no_data_found (P0002), so the
-- function needs only this one call and still tells "unknown link" (404) apart from "no events" (empty feed).
create or replace function public.calendar_feed_events(p_token uuid, p_all boolean default false)
returns table (
  id uuid,
  title text,
  description text,
  "startingDateTime" timestamptz,
  "endDateTime" timestamptz,
  place text,
  unanswered boolean
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from public.calendar_feed_tokens t where t.token = p_token) then
    raise exception 'unknown calendar feed token' using errcode = 'P0002';
  end if;

  return query
  select e.id, e.title, e.description, e."startingDateTime", e."endDateTime", e.place,
    coalesce(a.state = 'Unanswered'::public."EventAttendance", true)
  from public.calendar_feed_tokens t
  join public.events e on not e."isCancelled"
  left join public.event_attendance_user_mapping a on a.event = e.id and a."user" = t."user"
  where t.token = p_token
    and (
      -- Attending: no membership check, like before (an event stays after leaving its group).
      a.state in ('Attending'::public."EventAttendance",
                  'AttendingAsTrainer'::public."EventAttendance",
                  'AttendingAsTrial'::public."EventAttendance")
      or (
        p_all
        and a.state is distinct from 'Declined'::public."EventAttendance"
        and exists (
          select 1 from public.group_user_mapping gum
          where gum."group" = e."group"
            and gum."user" = t."user"
            and (gum.role in ('user'::public."GroupRole", 'admin'::public."GroupRole")
                 or (gum.role = 'trial'::public."GroupRole" and e.trials_open))
        )
      )
    );
end;
$$;
