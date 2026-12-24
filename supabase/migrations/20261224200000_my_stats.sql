-- "Meine Statistik" (/user/stats): the signed-in user's own trainings and matches.
-- Both functions return one row per calendar year with data, plus one row with year null for all years together,
-- so the page can switch between years without asking again. Years and weeks follow German time.
-- They only ever read the caller's own answers and matches; nobody can ask for someone else.

-- A visit is a past, not cancelled event answered with attending (as player, trainer or trial).
-- Every event counts, also one that needs no trainer, like in the admin analysis.
-- Security definer: like in the calendar feed, visits stay after leaving the group of the event.
create function public.my_training_stats()
returns table (
  year integer,
  attended integer,
  attended_year_before integer, -- for the running year only up to the same day of the year before
  month_counts integer[],       -- visits from January to December
  longest_streak_weeks integer, -- weeks in a row with at least one visit
  top_title text,               -- the training visited most
  top_count integer
)
language sql
stable
security definer
set search_path = ''
as $$
  with visits as (
    select e.title,
           e."startingDateTime" as starts_at,
           e."startingDateTime" at time zone 'Europe/Berlin' as local_start,
           extract(year from e."startingDateTime" at time zone 'Europe/Berlin')::integer as visit_year
      from public.event_attendance_user_mapping a
      join public.events e on e.id = a.event
     where a."user" = (select auth.uid())
       and a.state in ('Attending', 'AttendingAsTrainer', 'AttendingAsTrial')
       and not e."isCancelled"
       and e."startingDateTime" < now()
  ),
  -- Every visit twice: once for its year, once for all years (period null).
  period_visits as (
    select visit_year as period, * from visits
    union all
    select null, * from visits
  ),
  totals as (
    select period, count(*)::integer as attended from period_visits group by period
  ),
  -- Weeks in a row share the same first_week: each one is a week later and has a number one higher.
  streaks as (
    select period, count(*)::integer as weeks
      from (
        select period, week - 7 * row_number() over (partition by period order by week)::integer as first_week
          from (select distinct period, date_trunc('week', local_start)::date as week from period_visits) weeks
      ) numbered
     group by period, first_week
  ),
  top_trainings as (
    select distinct on (period) period, title, count(*)::integer as visits
      from period_visits
     group by period, title
     order by period, count(*) desc, max(starts_at) desc
  )
  select t.period,
         t.attended,
         (select count(*)::integer from visits
           where visit_year = t.period - 1 and starts_at < now() - interval '1 year'),
         array(
           select (select count(*)::integer from period_visits v
                    where v.period is not distinct from t.period and extract(month from v.local_start) = month)
             from generate_series(1, 12) month
            order by month
         ),
         (select max(weeks) from streaks s where s.period is not distinct from t.period),
         top.title,
         top.visits
    from totals t
    join top_trainings top on top.period is not distinct from t.period
   order by t.period desc nulls last
$$;

revoke all on function public.my_training_stats() from public, anon;
grant execute on function public.my_training_stats() to authenticated;

-- Only rated matches with a result count, like the win rate on the profile (sharedRecord.ts).
-- The three people are { name, avatar_url, wins, played } or null; wins are the caller's.
create function games.my_match_stats()
returns table (
  year integer,
  played integer,
  wins integer,
  best_partner jsonb,      -- highest win rate together
  frequent_opponent jsonb, -- most matches against each other
  toughest_opponent jsonb  -- lowest win rate against, only if the caller lost more than they won
)
language sql
stable
security invoker
set search_path = ''
as $$
  with me as (
    -- Older accounts have player = user id, newer ones are linked.
    select player from games.players
     where linked_user_id = (select auth.uid()) or (player = (select auth.uid()) and linked_user_id is null)
  ),
  set_counts as (
    select m.id,
           extract(year from m.created_at at time zone 'Europe/Berlin')::integer as match_year,
           me.player in (m.a_player_1, m.a_player_2) as in_team_a,
           array_remove(array[m.a_player_1, m.a_player_2], me.player) as others_a,
           array_remove(array[m.b_player_1, m.b_player_2], me.player) as others_b,
           count(*) filter (where s.team_a_score > s.team_b_score) as sets_a,
           count(*) filter (where s.team_b_score > s.team_a_score) as sets_b
      from me
      join games.match m on me.player in (m.a_player_1, m.a_player_2, m.b_player_1, m.b_player_2)
      join games.sets s on s.match = m.id and s.type = 'normal'
     where m.rated
     group by m.id, me.player
  ),
  -- With equal sets a match is a draw: neither won nor lost.
  results as (
    select match_year,
           case when in_team_a then others_a else others_b end as partners,
           case when in_team_a then others_b else others_a end as opponents,
           case when in_team_a then sets_a > sets_b else sets_b > sets_a end as won,
           case when in_team_a then sets_a < sets_b else sets_b < sets_a end as lost
      from set_counts
  ),
  -- Every match twice: once for its year, once for all years (period null).
  period_results as (
    select match_year as period, * from results
    union all
    select null, * from results
  ),
  match_people as (
    select period, won, lost, true as is_partner, unnest(partners) as player from period_results
    union all
    select period, won, lost, false, unnest(opponents) from period_results
  ),
  -- At least three matches together: fewer say nothing about a person.
  people as (
    select period, is_partner, player,
           count(*) as played,
           count(*) filter (where won) as wins,
           count(*) filter (where lost) as losses
      from match_people
     group by period, is_partner, player
    having count(*) >= 3
  ),
  named_people as (
    select people.*,
           people.wins::numeric / people.played as win_rate,
           jsonb_build_object(
             'name', coalesce(u.name, p.display_name),
             'avatar_url', coalesce(u."avatarUrl", p.rg_avatar_url),
             'wins', people.wins,
             'played', people.played
           ) as person
      from people
      join games.players p on p.player = people.player
      left join public."user" u on u.id = p.linked_user_id
  )
  select t.period,
         count(*)::integer,
         (count(*) filter (where t.won))::integer,
         (select person from named_people n
           where n.period is not distinct from t.period and is_partner and wins > 0
           order by win_rate desc, played desc, player limit 1),
         (select person from named_people n
           where n.period is not distinct from t.period and not is_partner
           order by played desc, wins desc, player limit 1),
         (select person from named_people n
           where n.period is not distinct from t.period and not is_partner and losses > wins
           order by win_rate, played desc, player limit 1)
    from period_results t
   group by t.period
   order by t.period desc nulls last
$$;

revoke all on function games.my_match_stats() from public, anon;
grant execute on function games.my_match_stats() to authenticated;
