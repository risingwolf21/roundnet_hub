-- 20261207120000_event_needs_trainer: events default to needing a trainer; single events store
-- the switch, series pass it on to their occurrences, and events_user_view exposes it.
BEGIN;
SET LOCAL TIME ZONE 'UTC';
SELECT plan(6);

RESET ROLE;
SELECT set_config('request.jwt.claims', NULL, true);

\set grp '00000000-0000-0000-0000-0000000014a1'
INSERT INTO public.event_group(id, name, visible, is_public) VALUES (:'grp', 'NT Group', true, true);
INSERT INTO public.group_user_mapping("user", "group", role) VALUES (tests.get_supabase_uid('user_1a'), :'grp', 'admin');

INSERT INTO public.events("key","title","description","startingDateTime","endDateTime","group")
VALUES ('nt-plain','Plain','—', now()+interval '1 day', now()+interval '1 day 2 hours', :'grp') RETURNING id AS ep \gset
SELECT is((SELECT needs_trainer FROM public.events WHERE id = :'ep'::uuid), true, 'events need a trainer by default');

-- Series without a trainer: occurrences take it, switching the series on changes coming occurrences.
INSERT INTO public.event_series("group", title, rrule, dtstart, duration, needs_trainer)
VALUES (:'grp', 'Party', 'FREQ=WEEKLY;INTERVAL=1;BYDAY=TU', now(), interval '2 hours', false) RETURNING id AS so \gset
INSERT INTO public.events("key","title","description","startingDateTime","endDateTime","group","series_id")
VALUES ('nt-series','Series','—', now()+interval '5 days', now()+interval '5 days 2 hours', :'grp', :'so') RETURNING id AS es \gset
SELECT is((SELECT needs_trainer FROM public.events WHERE id = :'es'::uuid), false, 'a new occurrence takes the setting of its series');
UPDATE public.event_series SET needs_trainer = true WHERE id = :'so'::uuid;
SELECT is((SELECT needs_trainer FROM public.events WHERE id = :'es'::uuid), true, 'changing the series changes its coming occurrences');

-- Single event created through insert_event_with_bring_items.
SELECT tests.authenticate_as('user_1a');
SELECT lives_ok(
  format($$SELECT public.insert_event_with_bring_items(%L::jsonb, NULL)$$, jsonb_build_object(
    'title', 'Weihnachtsfeier', 'description', '—', 'group', :'grp',
    'startingDateTime', (now() + interval '3 days')::text, 'endDateTime', (now() + interval '3 days 4 hours')::text,
    'needs_trainer', false)),
  'insert_event_with_bring_items accepts needs_trainer');
RESET ROLE;
SELECT is((SELECT needs_trainer FROM public.events WHERE title = 'Weihnachtsfeier' AND "group" = :'grp'::uuid), false, 'and stores it');

SELECT tests.authenticate_as('user_1a');
SELECT is((SELECT needs_trainer FROM public.events_user_view WHERE id = :'ep'::uuid), true, 'events_user_view exposes needs_trainer');

SELECT * FROM finish();
ROLLBACK;
