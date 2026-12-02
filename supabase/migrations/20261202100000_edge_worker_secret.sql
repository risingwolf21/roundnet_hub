-- Background edge functions (push-worker, event-creation, event-transformation-worker,
-- deadline-reminder-worker, sentry-report, fetch-bundesliga nightly, fetch-player-info single
-- player) were callable by anyone: the database calls them with the anon key (vault EDGE_BEARER),
-- which is public. They now also need the x-worker-secret header: a random secret the database
-- creates for itself in the vault and sends with every invoke_edge_function call. The functions
-- check it with is_worker_secret (service role only). Nothing to configure by hand.

do $$
begin
  if not exists (select 1 from vault.secrets where name = 'EDGE_WORKER_SECRET') then
    perform vault.create_secret(
      replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', ''),
      'EDGE_WORKER_SECRET',
      'Sent as x-worker-secret by public.invoke_edge_function; checked by the background edge functions');
  end if;
end;
$$;

create or replace function public.is_worker_secret(p_secret text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from vault.decrypted_secrets
    where name = 'EDGE_WORKER_SECRET' and decrypted_secret = p_secret and coalesce(p_secret, '') <> ''
  );
$$;

revoke execute on function public.is_worker_secret(text) from public, anon, authenticated;
grant execute on function public.is_worker_secret(text) to service_role;

CREATE OR REPLACE FUNCTION public.invoke_edge_function(p_function_name text, p_body jsonb DEFAULT '{}'::jsonb, p_timeout_ms integer DEFAULT 5000)
 RETURNS bigint
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$declare
  v_base   text;
  v_token  text;
  v_url    text;
  v_req_id bigint;
  v_headers jsonb;
  v_secret text;
begin
  -- Secrets zur Laufzeit aus Vault holen
  select decrypted_secret into v_base
  from vault.decrypted_secrets
  where name = 'EDGE_BASE_URL' limit 1;

  select decrypted_secret into v_token
  from vault.decrypted_secrets
  where name = 'EDGE_BEARER' limit 1;

  if v_base is null or v_token is null then
    raise warning 'Missing Vault secrets EDGE_BASE_URL or EDGE_BEARER';
    return -1;
  end if;

  v_url := rtrim(v_base, '/') || '/functions/v1/' || p_function_name;

  select decrypted_secret into v_secret
  from vault.decrypted_secrets
  where name = 'EDGE_WORKER_SECRET' limit 1;

  v_headers := jsonb_build_object(
    'Content-Type','application/json',
    'Authorization','Bearer ' || v_token,
    'x-worker-secret', coalesce(v_secret, '')
  );

  -- Asynchroner HTTP-POST (Start nach COMMIT der TX)
  select net.http_post(
           url := v_url,
           body := coalesce(p_body, '{}'::jsonb),
           headers := v_headers,
           timeout_milliseconds := p_timeout_ms
         )
    into v_req_id;

  return v_req_id;
end;$function$;
