-- Guard the date a challenge point is logged for.
--
-- increase_challenge_stats_count() stores the client-supplied `to_create_at` and enforces the
-- per-day / per-week caps only against the window around that date. Nothing stopped a client from
-- choosing a date in the future or outside the challenge, so a player could instantly fill in every
-- future week (and days before the challenge started) and jump the leaderboard. The UI already blocks
-- future days; this mirrors that rule on the server and also keeps points inside the challenge window.
-- Back-dating to an earlier day stays allowed (logging a point you forgot), as before.
create or replace function public.increase_challenge_stats_count(challenge_id uuid, amount numeric, to_create_at timestamp with time zone, image_url text default null::text, comment text default null::text, category text default null::text)
 returns challenge_stats
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare
  c          public.challenge;
  new_stat   public.challenge_stats;
  uid        uuid := auth.uid();
  week_start timestamptz;
  week_end   timestamptz;
  day_start  timestamptz;
  day_end    timestamptz;
  week_sum   numeric;
  day_sum    numeric;
begin
  if uid is null then
    raise exception 'unauthenticated' using errcode = '28P01';
  end if;

  if amount is null or amount <= 0 then
    raise exception 'amount must be > 0';
  end if;

  select * into c from public.challenge ch where ch.id = increase_challenge_stats_count.challenge_id;
  if c is null then
    raise exception 'Could not select given challenge';
  end if;

  if c.automated then
    raise exception 'This challenge is automated. You can not add any points manually';
  end if;

  if not public.is_full_member_of_group(c."group") then
    raise exception 'forbidden: not a member of the challenge''s group' using errcode = '42501';
  end if;

  -- The day a point is logged for cannot be in the future or outside the challenge window.
  -- (The UI blocks future days client-side; this is the server-side guard.)
  if to_create_at > now() then
    raise exception 'cannot log points for a day in the future' using errcode = '22023', hint = 'challenge_point_future';
  end if;
  if c.start_date is not null and to_create_at < date_trunc('day', c.start_date) then
    raise exception 'cannot log points before the challenge started' using errcode = '22023', hint = 'challenge_point_before_start';
  end if;
  if c.end_date is not null and to_create_at >= date_trunc('day', c.end_date) + interval '1 day' then
    raise exception 'cannot log points after the challenge ended' using errcode = '22023', hint = 'challenge_point_after_end';
  end if;

  if amount > c.max_points_per_day then
    raise exception 'Maximum points per day already reached';
  end if;
  if amount > c.max_points_per_week then
    raise exception 'Maximum points per week already reached';
  end if;

  week_start := date_trunc('week', to_create_at);
  week_end   := week_start + interval '7 days';
  day_start  := date_trunc('day', to_create_at);
  day_end    := day_start + interval '1 day';

  week_sum := public._sum_challenge_points_for_self(uid, c.id, week_start, week_end);
  day_sum  := public._sum_challenge_points_for_self(uid, c.id, day_start, day_end);

  if week_sum + amount > c.max_points_per_week then
    raise exception 'Maximum points per week already reached';
  end if;

  if day_sum + amount > c.max_points_per_day then
    raise exception 'Maximum points per day already reached';
  end if;

  insert into public.challenge_stats ("user", "challenge", "count", "created_at", "image_url")
  values (uid, c.id, amount, to_create_at, image_url)
  returning * into new_stat;

  insert into public.challenge_stats_meta ("challenge_stat", "category", "comment")
  values (new_stat.id, category, comment);

  return new_stat;
end;
$function$;
