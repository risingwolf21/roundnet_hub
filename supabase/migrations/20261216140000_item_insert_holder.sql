-- Creating an item with a holder counts as its first handover: write the history
-- entry and notify the holder, like key_handover does for later changes.
create or replace function public.trg_item_insert_holder()
 returns trigger
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare v_state text;
begin
  insert into public.item_history("past_user", "current_user", key)
  values (null, new."current_holder", new.id);

  begin
    perform notifications.notify_item_handover(new.id, null, new."current_holder", auth.uid());
  exception when others then
    get stacked diagnostics v_state = returned_sqlstate;
    insert into util.background_errors(source, op, ref_id, message, details)
    values (format('%s', TG_RELID::regclass), 'notify_item_handover', new.id, sqlerrm, jsonb_build_object(
      'row', pg_catalog.to_jsonb(new),
      'op', TG_OP,
      'state', v_state
    ));
  end;
  return new;
end;
$function$;

revoke execute on function public.trg_item_insert_holder() from public, anon, authenticated;

create trigger trg_item_insert_holder after insert on public.items
  for each row when (new."current_holder" is not null)
  execute function public.trg_item_insert_holder();
