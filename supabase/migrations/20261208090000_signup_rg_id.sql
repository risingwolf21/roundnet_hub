-- Sign-up: the optional RG ID ("SAR221") arrives as auth metadata and is saved on the new
-- player row, like a change on the Playerzone page. Setting it fires
-- fetch_player_info_after_rg_id_change, which loads the rating from the Playerzone.
-- An RG ID of the wrong shape is ignored, so it never blocks the sign-up (the form checks it).
-- Same as 20261110100000_guest_trials_screens otherwise.
CREATE OR REPLACE FUNCTION public.trg_handle_new_auth_user()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$DECLARE
  v_name    text;
  v_display text;
  v_lang    text;
  v_rg_id   text;
BEGIN
  -- Aus Metadata sinnvolle Werte ziehen, mit Fallbacks
  v_name    := COALESCE(
                 NEW.raw_user_meta_data->>'name',
                 NEW.raw_user_meta_data->>'displayName',
                 'Anonymous'
               );

  v_display := COALESCE(
                 NEW.raw_user_meta_data->>'displayName',
                 v_name
               );

  -- Only the two supported languages are accepted; anything else falls back to German.
  v_lang := CASE WHEN NEW.raw_user_meta_data->>'language' = 'en' THEN 'en' ELSE 'de' END;

  INSERT INTO public."user"("id","displayName","email","name","language")
  VALUES (NEW.id, v_display, COALESCE(NEW.email, ''), v_name, v_lang)
  ON CONFLICT ("id") DO NOTHING;

  -- The player row was created by trg_user_to_player on the insert above.
  v_rg_id := upper(btrim(NEW.raw_user_meta_data->>'rg_id'));
  IF v_rg_id ~ '^[A-Z]{3}[0-9]+$' THEN
    UPDATE games.players SET rg_id = v_rg_id WHERE linked_user_id = NEW.id;
  END IF;

  RETURN NEW;
END;$function$;
