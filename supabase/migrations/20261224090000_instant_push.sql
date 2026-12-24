-- Pushes go out within seconds: the push worker is called as soon as a push is created. The cron job
-- push_worker_quick (every minute) stays for retries and as a safety net.

CREATE FUNCTION notifications.call_push_worker()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  -- One call per transaction is enough: it is sent after the commit and handles every push created until then.
  if coalesce(current_setting('notifications.worker_called', true), '') = 'yes'
     or not exists (select 1 from new_targets) then
    return null;
  end if;
  perform set_config('notifications.worker_called', 'yes', true);
  perform public.invoke_edge_function('push-worker');
  return null;
exception when others then
  -- A failed call must not undo the comment, event, ... that caused the push; the cron job sends it.
  raise warning 'push-worker was not called: %', sqlerrm;
  return null;
end;
$function$;

REVOKE ALL ON FUNCTION notifications.call_push_worker() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER trg_call_push_worker
  AFTER INSERT ON notifications.notification_outbox_targets
  REFERENCING NEW TABLE AS new_targets
  FOR EACH STATEMENT EXECUTE FUNCTION notifications.call_push_worker();

-- Asks for exactly the jobs the worker fetches. Before, it looked at the last answer of each device and missed
-- those where the push service had not answered at all (last_status 0): they waited for the next other push.
CREATE OR REPLACE FUNCTION public.run_push_worker_if_needed()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  -- A run that died before finishing leaves its jobs 'processing'; next_attempt_at is the end of its lease.
  update notifications.notification_outbox
     set status = 'pending'
   where status = 'processing'
     and next_attempt_at <= now();

  if exists (
    select 1
      from notifications.notification_outbox
     where status = 'pending'
       and next_attempt_at <= now()
  ) then
    return jsonb_build_object('request_id', public.invoke_edge_function('push-worker'));
  end if;
  return jsonb_build_object('processed', 0, 'skipped', true);
end;
$function$;

-- As before, but people without a device get status 'no_subscriptions' at once (as enqueue_notification does),
-- so the worker doesn't spend time on them.
CREATE OR REPLACE FUNCTION notifications.notify_emit(p_recipients uuid[], p_topic text, p_title text, p_body text, p_data jsonb, p_source_type text, p_source_id uuid, p_urgency text, p_scope_type text, p_scope_id uuid, p_title_en text DEFAULT NULL::text, p_body_en text DEFAULT NULL::text)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$declare
  v_cnt int := 0;
  v_tenant uuid := '00000000-0000-0000-0000-000000000000'::uuid;
begin
  if coalesce(array_length(p_recipients, 1), 0) = 0 then
    return 0;
  end if;

  with r as (
    select distinct unnest(p_recipients)::uuid as uid
  ),
  allowed as (
    select r.uid, coalesce(u.language, 'de') = 'en' as en
    from r
    left join public."user" u on u.id = r.uid
    where notifications.is_topic_enabled_for_user(
      r.uid,
      v_tenant,
      p_topic,
      p_scope_type,
      p_scope_id
    )
  ),
  ins as (
    insert into notifications.notifications(
      "user", tenant, topic, title, body, data, source_type, source_id
    )
    select a.uid, v_tenant, p_topic,
           case when a.en then coalesce(p_title_en, p_title) else p_title end,
           case when a.en then coalesce(p_body_en, p_body) else p_body end,
           p_data, p_source_type, p_source_id
    from allowed a
    returning id, "user", title, body
  ),
  outbox as (
    insert into notifications.notification_outbox(
      "user", tenant, title, body, data, urgency, notification, status, sent_at
    )
    select i."user", v_tenant, i.title, i.body, p_data, p_urgency, i.id,
           case when d.has_device then 'pending' else 'no_subscriptions' end,
           case when d.has_device then null else now() end
    from ins i
    cross join lateral (
      select exists (
        select 1
          from notifications.web_push_subscriptions s
         where s."user" = i."user" and s.revoked_at is null
      ) as has_device
    ) d
    returning id, "user"
  ),
  targets as (
     insert into notifications.notification_outbox_targets(outbox_id, subscription_id)
  select o.id, s.id
  from outbox o
  join notifications.web_push_subscriptions s
    on s."user" = o."user"
   and s.revoked_at is null
   returning outbox_id
  )

  -- Achtung: row_count wäre Targets; wir wollen #Empfänger => outbox count
  select count(*) into v_cnt from outbox;
  return v_cnt;
end;$function$;
