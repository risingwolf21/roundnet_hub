BEGIN;

SET LOCAL TIME ZONE 'UTC';
SELECT plan(12);

-- Seed: Permissions 'items.manage' und 'items.update.holder'
INSERT INTO public.permissions(name) VALUES ('items.manage'), ('items.update.holder') ON CONFLICT DO NOTHING;

-- Gruppe 42 bekommt (zunächst) KEINE items.manage – das fügen wir später zum Test hinzu
DELETE FROM public.group_permissions
WHERE "group" = '00000000-0000-0000-0000-000000000042' AND permission = 'items.manage';
-- Übergaben darf Gruppe 42 eintragen
INSERT INTO public.group_permissions("group","permission")
VALUES ('00000000-0000-0000-0000-000000000042','items.update.holder')
ON CONFLICT DO NOTHING;

-- Gegenstand ohne Typ und ohne Gruppe
INSERT INTO public.items(id, name, color, current_holder)
VALUES (1000, 'Keller Schlüssel A', '#88AEBF', NULL);

SELECT ok(
  EXISTS (SELECT 1 FROM public.items WHERE id = 1000),
  'Item wurde angelegt'
);

-- 1) Als a1 einloggen (hat items.update.holder über Gruppe 42)
SELECT tests.authenticate_as('user_1a');

-- 2) Übergabe an a2 sollte gehen
SELECT results_eq(
  $$ SELECT key_id, holder FROM public.key_handover(1000::bigint, tests.get_supabase_uid('user_2a')) $$,
  $$ VALUES (1000::bigint, tests.get_supabase_uid('user_2a')) $$,
  'Übergabe mit items.update.holder erlaubt'
);

-- 3) Handover-Log geschrieben?
SELECT cmp_ok(
  (SELECT COUNT(*)::bigint
     FROM public.item_history h
    WHERE h.key = 1000),
  '>='::text, 1::bigint,
  'item_history hat mindestens einen Eintrag'
);

-- 4) Ohne Gruppe gibt es keine Gruppenregel mehr: Empfänger kann jeder sein
SELECT results_eq(
  $$ SELECT key_id, holder FROM public.key_handover(1000::bigint, tests.get_supabase_uid('user_2b')) $$,
  $$ VALUES (1000::bigint, tests.get_supabase_uid('user_2b')) $$,
  'Übergabe an Person außerhalb jeder Gruppe erlaubt'
);

-- 5) Ohne items.update.holder keine Übergabe
SELECT tests.authenticate_as('user_2b');
SELECT throws_ok(
  $$ SELECT key_id, holder FROM public.key_handover(1000::bigint, tests.get_supabase_uid('user_2b')) $$,
  '42501', NULL,
  'Übergabe ohne items.update.holder verboten'
);

-- 6) Alle angemeldeten Nutzer sehen Gegenstände und ihren Verlauf
SELECT ok(EXISTS (SELECT 1 FROM public.items WHERE id = 1000), 'Gegenstand für Nicht-Mitglieder sichtbar');
SELECT ok(EXISTS (SELECT 1 FROM public.item_history WHERE key = 1000), 'Verlauf für Nicht-Mitglieder sichtbar');

select tests.authenticate_as_service_role();
-- 7) items.manage an Gruppe 42 vergeben -> a1 darf jetzt ändern
INSERT INTO public.group_permissions("group","permission")
VALUES ('00000000-0000-0000-0000-000000000042','items.manage')
ON CONFLICT DO NOTHING;

SELECT tests.authenticate_as('user_1a');

SELECT ok(
  (SELECT (public.edit_item(1000, 'Neuer Name', '#112233', 'ball')).id IS NOT NULL),
  'Mit items.manage ist Edit erlaubt (edit_item)'
);

SELECT results_eq(
  $$ SELECT name, color, icon FROM public.items WHERE id = 1000 $$,
  $$ VALUES ('Neuer Name','#112233','ball') $$,
  'Name/Color/Icon erfolgreich geändert'
);

-- 8) Event braucht den Gegenstand: Sicht sagt, ob ein Halter zugesagt hat
select tests.authenticate_as_service_role();
UPDATE public.items SET current_holder = tests.get_supabase_uid('user_2a') WHERE id = 1000;
INSERT INTO public.events(id, "key", title, description, "startingDateTime", "endDateTime", "group", required_items)
VALUES ('00000000-0000-0000-0000-00000000a071', 'items-required', 'T', 'D', now() + interval '1 day',
        now() + interval '1 day 2 hours', '00000000-0000-0000-0000-000000000042', ARRAY[1000]::bigint[]);
INSERT INTO public.events(id, "key", title, description, "startingDateTime", "endDateTime", "group")
VALUES ('00000000-0000-0000-0000-00000000a072', 'items-none', 'T', 'D', now() + interval '1 day',
        now() + interval '1 day 2 hours', '00000000-0000-0000-0000-000000000042');

SELECT is(
  (SELECT required_item_holder_attending FROM public.events_user_view WHERE id = '00000000-0000-0000-0000-00000000a071'),
  false,
  'Gegenstand benötigt, Halter (user_2a) hat nicht zugesagt'
);

INSERT INTO public.event_attendance_user_mapping("user","event","state")
VALUES (tests.get_supabase_uid('user_2a'), '00000000-0000-0000-0000-00000000a071', 'Attending');

SELECT is(
  (SELECT required_item_holder_attending FROM public.events_user_view WHERE id = '00000000-0000-0000-0000-00000000a071'),
  true,
  'Halter hat zugesagt'
);

SELECT is(
  (SELECT required_item_holder_attending FROM public.events_user_view WHERE id = '00000000-0000-0000-0000-00000000a072'),
  NULL::boolean,
  'Ohne benötigte Gegenstände ist der Wert NULL'
);

SELECT * FROM finish();
ROLLBACK;
