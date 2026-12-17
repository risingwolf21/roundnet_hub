-- Rich demo data for LOCAL development: every feature switched on and filled with data.
--
-- Load it right after `supabase db reset` (which loads supabase/seed.sql first):
--   yarn db:seed:dev          (or: yarn db:reset:dev to reset and seed in one go)
-- Or let `supabase db reset` load it by adding to your local supabase/config.toml:
--   [db.seed]
--   sql_paths = ["./seed.sql", "./seeds/dev_seed.sql"]
--
-- Not loaded in CI: pgTAP and Playwright run on supabase/seed.sql only, so this data
-- cannot collide with their texts or counts.
--
-- Logins (password for all: password123)
--   admin@seed.local     Alex Admin      every permission and feature (group "Vorstand" + direct grants)
--   trainer@seed.local   Tina Trainer    club member + "Trainer" subgroup (coaching, constellations)
--   paul@seed.local      Paul Spieler    club + beginners member, Bundesliga roster
--   pia@seed.local       Pia Spielerin   club + beginners member
--   max@seed.local       Max Mustermann  club member
--   lena@seed.local      Lena Netz       club member
--   theo@seed.local      Theo Probe      trial member of the beginners group
--   rita@seed.local      Rita Anfrage    join request pending for the club
--
-- All dates are relative to the time of seeding, so the data always has past and upcoming events.

-- Triggers warn about missing push secrets (Vault) locally; that is expected.
SET client_min_messages = error;

DO $seed$
DECLARE
  v_pw text := extensions.crypt('password123', extensions.gen_salt('bf'));
  v_week timestamptz := date_trunc('week', now() AT TIME ZONE 'Europe/Berlin') AT TIME ZONE 'Europe/Berlin'; -- this Monday 00:00 Berlin

  -- users
  u_admin   uuid := 'de000000-0000-4000-8000-000000000001';
  u_trainer uuid := 'de000000-0000-4000-8000-000000000002';
  u_paul    uuid := 'de000000-0000-4000-8000-000000000003';
  u_pia     uuid := 'de000000-0000-4000-8000-000000000004';
  u_max     uuid := 'de000000-0000-4000-8000-000000000005';
  u_lena    uuid := 'de000000-0000-4000-8000-000000000006';
  u_theo    uuid := 'de000000-0000-4000-8000-000000000007';
  u_rita    uuid := 'de000000-0000-4000-8000-000000000008';

  -- groups
  g_club     uuid := 'de000000-0000-4000-8000-0000000000a1';
  g_board    uuid := 'de000000-0000-4000-8000-0000000000a2';
  g_trainer  uuid := 'de000000-0000-4000-8000-0000000000a3';
  g_beginner uuid := 'de000000-0000-4000-8000-0000000000a4';

  -- series and single events
  s_training uuid := 'de000000-0000-4000-8000-0000000000b1';
  s_beginner uuid := 'de000000-0000-4000-8000-0000000000b2';
  e_tourney  uuid := 'de000000-0000-4000-8000-0000000000c1';
  e_party    uuid := 'de000000-0000-4000-8000-0000000000c2';
  e_cancel   uuid := 'de000000-0000-4000-8000-0000000000c3';
  e_summer   uuid := 'de000000-0000-4000-8000-0000000000c4';
  e_next     uuid; -- next club training (from the series)
  e_last     uuid; -- last club training in the past

  -- players (games.players.player, not the user id)
  p_admin uuid; p_trainer uuid; p_paul uuid; p_pia uuid; p_max uuid; p_lena uuid;

  i_key bigint; i_net bigint; i_balls bigint;
  v_match uuid;
  v_payment bigint;
  v_drink uuid := gen_random_uuid();
  v_challenge uuid := gen_random_uuid();
  v_round uuid := gen_random_uuid();
  v_jersey uuid := gen_random_uuid();
  v_hoodie uuid := gen_random_uuid();
  v_jersey_m uuid := gen_random_uuid();
  v_hoodie_l uuid := gen_random_uuid();
  v_order uuid;
  v_ann1 uuid := gen_random_uuid();
  v_ann2 uuid := gen_random_uuid();
  v_comment uuid := gen_random_uuid();
  v_item uuid;
  v_season bigint;
  v_league bigint;
  r record;
BEGIN
  -- Safety net: only ever run this on a fresh local database.
  IF EXISTS (SELECT 1 FROM auth.users WHERE email NOT LIKE '%@test.com') THEN
    RAISE EXCEPTION 'dev_seed.sql: database already has real users or was seeded before. Run it only right after `supabase db reset` on your LOCAL stack.';
  END IF;

  ---------------------------------------------------------------------------
  -- Permissions and features (all the app knows, see src/generated/supabase-types.ts)
  ---------------------------------------------------------------------------
  INSERT INTO public.permissions (name)
  SELECT unnest(ARRAY[
    'bundesliga.admin', 'bundesliga.captain', 'challenge.manage', 'grants.manage',
    'challenges.create.own-group', 'challenges.edit.own-group', 'challenges.stats.read',
    'challenges.stats.write', 'challenge.create', 'drinks.confirm.payments', 'drinks.edit',
    'drinks.history.admin', 'drinks.history.select', 'drinks.manage', 'drinks.purchase',
    'drinks.select', 'drinks.view.own-history', 'drinks.view.own-payments', 'event.admin.view',
    'event.cancel', 'event.comment', 'event.create.constellations', 'announcements.create',
    'constellations.use', 'event.delete', 'event.transform', 'event.edit', 'event.manage.attendees',
    'event.signup', 'event.signup.trainer', 'games.create', 'games.admin', 'games.admin.view',
    'games.delete.own', 'games.update.score', 'games.view.own', 'groups.manage.admin',
    'items.manage', 'items.update.holder', 'supabase.admin', 'reset_user_password', 'users.manage',
    'admin.analytics.view', 'admin.audit.view', 'games.create.guest-player',
    'games.create.guest-player.with_index', 'testlab', 'games.admin.merge_accounts',
    'playerzone.refresh', 'shop.manage'
  ])
  ON CONFLICT DO NOTHING;

  INSERT INTO public.features (name)
  SELECT unnest(ARRAY[
    'announcements', 'bundesliga', 'challenges', 'coaching', 'costs', 'drinks', 'events',
    'events.trials', 'events.trials.guests', 'events.transformations', 'games', 'items', 'shop'
  ])
  ON CONFLICT DO NOTHING;

  ---------------------------------------------------------------------------
  -- Users (the auth trigger creates public.user and games.players)
  ---------------------------------------------------------------------------
  INSERT INTO auth.users (
    instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
    confirmation_token, recovery_token, email_change_token_new, email_change,
    email_change_token_current, phone_change, phone_change_token, reauthentication_token,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at
  )
  SELECT '00000000-0000-0000-0000-000000000000', id, 'authenticated', 'authenticated', email, v_pw, now(),
         '', '', '', '', '', '', '', '',
         '{"provider": "email", "providers": ["email"]}',
         jsonb_build_object('name', name, 'displayName', name, 'email_verified', true),
         now() - interval '90 days', now()
  FROM (VALUES
    (u_admin,   'admin@seed.local',   'Alex Admin'),
    (u_trainer, 'trainer@seed.local', 'Tina Trainer'),
    (u_paul,    'paul@seed.local',    'Paul Spieler'),
    (u_pia,     'pia@seed.local',     'Pia Spielerin'),
    (u_max,     'max@seed.local',     'Max Mustermann'),
    (u_lena,    'lena@seed.local',    'Lena Netz'),
    (u_theo,    'theo@seed.local',    'Theo Probe'),
    (u_rita,    'rita@seed.local',    'Rita Anfrage')
  ) AS t(id, email, name);

  INSERT INTO auth.identities (id, user_id, provider_id, provider, identity_data, last_sign_in_at, created_at, updated_at)
  SELECT gen_random_uuid(), id, id::text, 'email',
         jsonb_build_object('sub', id::text, 'email', email, 'email_verified', true),
         now(), now(), now()
  FROM auth.users WHERE email LIKE '%@seed.local';

  SELECT player INTO p_admin   FROM games.players WHERE linked_user_id = u_admin;
  SELECT player INTO p_trainer FROM games.players WHERE linked_user_id = u_trainer;
  SELECT player INTO p_paul    FROM games.players WHERE linked_user_id = u_paul;
  SELECT player INTO p_pia     FROM games.players WHERE linked_user_id = u_pia;
  SELECT player INTO p_max     FROM games.players WHERE linked_user_id = u_max;
  SELECT player INTO p_lena    FROM games.players WHERE linked_user_id = u_lena;

  UPDATE games.players SET rg_id = 'GER90001', rg_index = 1450, gender = 'm' WHERE player = p_admin;
  -- Women: rg_index is the women index (profile badge), rg_open_index the open one (Hub index start).
  UPDATE games.players SET rg_id = 'GER90002', rg_index = 1380, rg_open_index = 1150, gender = 'w' WHERE player = p_trainer;
  UPDATE games.players SET rg_id = 'GER90003', rg_index = 1300, gender = 'm' WHERE player = p_paul;
  UPDATE games.players SET rg_id = 'GER90004', rg_index = 1250, gender = 'w' WHERE player = p_pia;
  UPDATE games.players SET gender = 'm', start_level = 'intermediate' WHERE player = p_max;
  UPDATE games.players SET gender = 'w' WHERE player = p_lena;

  ---------------------------------------------------------------------------
  -- Groups, memberships and grants
  ---------------------------------------------------------------------------
  INSERT INTO public.event_group (id, name, description, color, is_public, need_request_to_join, visible, parent_group) VALUES
    (g_club,     'Roundnet Club',   'Hauptgruppe des Vereins (Seed)', '#2563eb', true,  true,  true, NULL),
    (g_board,    'Vorstand',        'Admins mit allen Rechten (Seed)', '#dc2626', false, true,  true, NULL),
    (g_trainer,  'Trainer',         'Trainerteam (Seed)',              '#16a34a', false, true,  true, g_club),
    (g_beginner, 'Anfängertraining','Offenes Training mit Probetraining (Seed)', '#f59e0b', true, false, true, g_club);

  INSERT INTO public.group_user_mapping ("user", "group", role) VALUES
    (u_admin, g_club, 'admin'), (u_admin, g_board, 'admin'), (u_admin, g_trainer, 'admin'), (u_admin, g_beginner, 'admin'),
    (u_trainer, g_club, 'user'), (u_trainer, g_trainer, 'user'), (u_trainer, g_beginner, 'user'),
    (u_paul, g_club, 'user'), (u_paul, g_beginner, 'user'),
    (u_pia,  g_club, 'user'), (u_pia,  g_beginner, 'user'),
    (u_max,  g_club, 'user'),
    (u_lena, g_club, 'user'),
    (u_rita, g_club, 'joinRequested');
  INSERT INTO public.group_user_mapping ("user", "group", role, trial_event_limit) VALUES
    (u_theo, g_beginner, 'trial', 3);

  -- Vorstand: everything
  INSERT INTO public.group_permissions ("group", permission) SELECT g_board, name FROM public.permissions;
  INSERT INTO public.group_features ("group", feature) SELECT g_board, name FROM public.features;
  -- Admin also holds every grant directly (shows up in the rights manager as a platform admin)
  INSERT INTO public.user_direct_grants ("user", kind, key)
    SELECT u_admin, 'perm'::public.grant_kind, name FROM public.permissions
    UNION ALL SELECT u_admin, 'feat'::public.grant_kind, name FROM public.features;

  -- Club: every feature, normal player rights
  INSERT INTO public.group_features ("group", feature) SELECT g_club, name FROM public.features;
  INSERT INTO public.group_permissions ("group", permission)
  SELECT g_club, unnest(ARRAY[
    'event.signup', 'event.comment', 'games.create', 'games.view.own', 'games.update.score',
    'games.delete.own', 'games.create.guest-player', 'challenges.stats.read', 'challenges.stats.write',
    'items.update.holder', 'drinks.select', 'drinks.purchase', 'drinks.view.own-history',
    'drinks.view.own-payments', 'drinks.history.select'
  ]);

  -- Trainer: coaching page, constellations, attendee management
  INSERT INTO public.group_features ("group", feature) VALUES (g_trainer, 'coaching'), (g_trainer, 'events');
  INSERT INTO public.group_permissions ("group", permission)
  SELECT g_trainer, unnest(ARRAY[
    'event.signup', 'event.signup.trainer', 'event.manage.attendees', 'event.create.constellations',
    'constellations.use', 'bundesliga.captain'
  ]);

  -- Beginners: trial trainings incl. guest links
  INSERT INTO public.group_features ("group", feature) VALUES
    (g_beginner, 'events'), (g_beginner, 'events.trials'), (g_beginner, 'events.trials.guests');
  INSERT INTO public.group_permissions ("group", permission) VALUES
    (g_beginner, 'event.signup'), (g_beginner, 'event.comment');

  INSERT INTO public.trial_invites ("group", event_limit, expires_at, max_uses, created_by)
  VALUES (g_beginner, 3, now() + interval '30 days', 20, u_admin);

  ---------------------------------------------------------------------------
  -- Items (keys etc.)
  ---------------------------------------------------------------------------
  INSERT INTO public.items (name, color, current_holder) VALUES ('Hallenschlüssel', '#f59e0b', u_trainer) RETURNING id INTO i_key;
  INSERT INTO public.items (name, color, current_holder) VALUES ('Netztasche', '#2563eb', u_admin) RETURNING id INTO i_net;
  INSERT INTO public.items (name, color, current_holder) VALUES ('Ballsack', '#16a34a', u_paul) RETURNING id INTO i_balls;
  INSERT INTO public.item_history (created_at, key, "current_user", past_user) VALUES
    (now() - interval '14 days', i_key, u_admin, NULL),
    (now() - interval '7 days',  i_key, u_trainer, u_admin),
    (now() - interval '3 days',  i_balls, u_paul, u_pia);

  ---------------------------------------------------------------------------
  -- Events: two weekly series (past + upcoming occurrences) and single events
  ---------------------------------------------------------------------------
  INSERT INTO public.event_series (
    id, key, "group", title, description, place, timezone, rrule, recurrence, dtstart, duration,
    meeting_offset, max_attendees, items_enabled, constellations_enabled, items_template,
    required_items, created_by
  ) VALUES (
    s_training, s_training::text, g_club, 'Vereinstraining', 'Normales Training für alle Mitglieder.',
    'Sporthalle Mitte, Hauptstraße 1', 'Europe/Berlin', 'FREQ=WEEKLY;INTERVAL=1;BYDAY=TU', 'Weekly',
    v_week - interval '21 days' + interval '1 day 19 hours', interval '2 hours',
    interval '-15 minutes', 12, true, true,
    '[{"name":"Bälle","unit":"Stk","required_qty":6,"sort_order":1},{"name":"Netze","unit":"Stk","required_qty":3,"sort_order":2}]',
    ARRAY[i_key, i_net], u_admin
  );
  INSERT INTO public.event_series (
    id, key, "group", title, description, place, timezone, rrule, recurrence, dtstart, duration,
    max_attendees, max_trial_attendees, trials_open, created_by
  ) VALUES (
    s_beginner, s_beginner::text, g_beginner, 'Anfängertraining', 'Für Neue und Probetrainings.',
    'Sporthalle Mitte, Hauptstraße 1', 'Europe/Berlin', 'FREQ=WEEKLY;INTERVAL=1;BYDAY=TH', 'Weekly',
    v_week - interval '21 days' + interval '3 days 18 hours', interval '90 minutes',
    10, 3, true, u_admin
  );
  PERFORM public._expand_series_sql(s_training, 50, now() - interval '22 days');
  PERFORM public._expand_series_sql(s_beginner, 50, now() - interval '22 days');

  SELECT id INTO e_next FROM public.events WHERE series_id = s_training AND "startingDateTime" > now() ORDER BY "startingDateTime" LIMIT 1;
  SELECT id INTO e_last FROM public.events WHERE series_id = s_training AND "startingDateTime" < now() ORDER BY "startingDateTime" DESC LIMIT 1;

  INSERT INTO public.events (
    id, "group", title, description, place, "startingDateTime", "endDateTime", "meetingDateTime",
    "answerDeadline", "maxAttendees", needs_trainer, constellations_enabled, items_enabled, "isCancelled"
  ) VALUES
    (e_tourney, g_club, 'Turniervorbereitung', 'Nur 4 Plätze: wer zu spät kommt, landet auf der Warteliste.',
      'Beachpark Süd', v_week + interval '9 days 18 hours', v_week + interval '9 days 21 hours', v_week + interval '9 days 17 hours 45 minutes',
      v_week + interval '8 days 12 hours', 4, true, true, false, false),
    (e_party, g_club, 'Weihnachtsfeier', 'Jeder bringt etwas mit, siehe Mitbringliste.',
      'Vereinsheim', v_week + interval '12 days 19 hours', v_week + interval '12 days 23 hours', NULL,
      NULL, NULL, false, false, true, false),
    (e_cancel, g_club, 'Freies Spielen', 'Fällt wegen Hallensperrung aus.',
      'Sporthalle Mitte, Hauptstraße 1', v_week + interval '5 days 18 hours', v_week + interval '5 days 20 hours', NULL,
      NULL, NULL, false, false, false, true),
    (e_summer, g_club, 'Sommerturnier', 'Internes Turnier mit Spielen und Index-Wertung.',
      'Beachpark Süd', now() - interval '30 days', now() - interval '30 days' + interval '5 hours', NULL,
      NULL, NULL, false, true, false, false);

  -- Required items on the next training are already set through the series; bring list for the party
  INSERT INTO public.event_bring_items (id, event, name, unit, required_qty, sort_order, created_by) VALUES
    (gen_random_uuid(), e_party, 'Kuchen', 'Stk', 3, 1, u_admin),
    (gen_random_uuid(), e_party, 'Getränke', 'Kisten', 4, 2, u_admin);
  INSERT INTO public.event_bring_pledges (event, item, qty, "user")
    SELECT e_party, id, 1, u_pia FROM public.event_bring_items WHERE event = e_party AND name = 'Kuchen';
  INSERT INTO public.event_bring_pledges (event, item, qty, "user")
    SELECT e_party, id, 2, u_max FROM public.event_bring_items WHERE event = e_party AND name = 'Getränke';

  -- Attendance: every past training with a mix of answers
  FOR r IN SELECT id FROM public.events WHERE series_id = s_training AND "startingDateTime" < now() LOOP
    INSERT INTO public.event_attendance_user_mapping (event, "user", state) VALUES
      (r.id, u_trainer, 'AttendingAsTrainer'), (r.id, u_admin, 'Attending'), (r.id, u_paul, 'Attending'),
      (r.id, u_pia, 'Attending'), (r.id, u_max, 'Declined'), (r.id, u_lena, 'Attending');
  END LOOP;
  FOR r IN SELECT id FROM public.events WHERE series_id = s_beginner AND "startingDateTime" < now() LOOP
    INSERT INTO public.event_attendance_user_mapping (event, "user", state) VALUES
      (r.id, u_trainer, 'AttendingAsTrainer'), (r.id, u_paul, 'Attending'), (r.id, u_pia, 'Attending');
  END LOOP;
  -- Next training: trainer + some answers, admin and Lena still open
  INSERT INTO public.event_attendance_user_mapping (event, "user", state) VALUES
    (e_next, u_trainer, 'AttendingAsTrainer'), (e_next, u_paul, 'Attending'),
    (e_next, u_pia, 'Attending'), (e_next, u_max, 'Declined');
  -- Tournament prep: full (4) + waiting list
  INSERT INTO public.event_attendance_user_mapping (event, "user", state, "lastUpdate") VALUES
    (e_tourney, u_admin, 'Attending', now() - interval '5 hours'),
    (e_tourney, u_paul,  'Attending', now() - interval '4 hours'),
    (e_tourney, u_pia,   'Attending', now() - interval '3 hours'),
    (e_tourney, u_lena,  'Attending', now() - interval '2 hours'),
    (e_tourney, u_max,   'Waiting',   now() - interval '1 hour');
  -- Party: no trainer needed
  INSERT INTO public.event_attendance_user_mapping (event, "user", state) VALUES
    (e_party, u_admin, 'Attending'), (e_party, u_pia, 'Attending'), (e_party, u_max, 'Attending'), (e_party, u_paul, 'Declined');
  -- Summer tournament (past)
  INSERT INTO public.event_attendance_user_mapping (event, "user", state) VALUES
    (e_summer, u_admin, 'Attending'), (e_summer, u_trainer, 'Attending'), (e_summer, u_paul, 'Attending'),
    (e_summer, u_pia, 'Attending'), (e_summer, u_max, 'Attending'), (e_summer, u_lena, 'Attending');
  -- Beginners: trial member and a regular on the next session
  INSERT INTO public.event_attendance_user_mapping (event, "user", state)
  SELECT id, u_theo, 'AttendingAsTrial' FROM public.events
   WHERE series_id = s_beginner AND "startingDateTime" > now() ORDER BY "startingDateTime" LIMIT 1;
  INSERT INTO public.event_attendance_user_mapping (event, "user", state)
  SELECT id, u_pia, 'Attending' FROM public.events
   WHERE series_id = s_beginner AND "startingDateTime" > now() ORDER BY "startingDateTime" LIMIT 1;

  -- Comments (with a reply)
  INSERT INTO public.event_comments (id, event, "user", "displayName", comment, created_at) VALUES
    (v_comment, e_next, u_paul, 'Paul Spieler', 'Bringt jemand eine Pumpe mit?', now() - interval '6 hours');
  INSERT INTO public.event_comments (event, "user", "displayName", comment, reply_to, created_at) VALUES
    (e_next, u_trainer, 'Tina Trainer', 'Ja, ich habe eine dabei.', v_comment, now() - interval '5 hours'),
    (e_tourney, u_admin, 'Alex Admin', 'Bitte pünktlich sein, wir starten mit Aufwärmen.', NULL, now() - interval '2 hours');

  ---------------------------------------------------------------------------
  -- Games: rated matches at the summer tournament + last training, one open (unscored)
  ---------------------------------------------------------------------------
  INSERT INTO games.match (event, created_by, a_player_1, a_player_2, b_player_1, b_player_2, created_at)
    VALUES (e_summer, u_admin::text, p_admin, p_pia, p_paul, p_lena, now() - interval '30 days') RETURNING id INTO v_match;
  INSERT INTO games.sets (match, set_number, team_a_score, team_b_score) VALUES (v_match, 1, 21, 17), (v_match, 2, 19, 21), (v_match, 3, 15, 11);
  INSERT INTO games.match (event, created_by, a_player_1, a_player_2, b_player_1, b_player_2, created_at)
    VALUES (e_summer, u_admin::text, p_trainer, p_max, p_admin, p_paul, now() - interval '30 days') RETURNING id INTO v_match;
  INSERT INTO games.sets (match, set_number, team_a_score, team_b_score) VALUES (v_match, 1, 21, 15), (v_match, 2, 21, 18);
  INSERT INTO games.match (event, created_by, a_player_1, a_player_2, b_player_1, b_player_2, created_at)
    VALUES (e_last, u_trainer::text, p_pia, p_lena, p_trainer, p_paul, now() - interval '6 days') RETURNING id INTO v_match;
  INSERT INTO games.sets (match, set_number, team_a_score, team_b_score) VALUES (v_match, 1, 18, 21), (v_match, 2, 21, 16), (v_match, 3, 13, 15);
  -- Unrated game from the constellations page (no event)
  INSERT INTO games.match (event, created_by, rated, a_player_1, a_player_2, b_player_1, b_player_2, created_at)
    VALUES (NULL, u_trainer::text, false, p_max, p_lena, p_pia, p_admin, now() - interval '2 days') RETURNING id INTO v_match;
  INSERT INTO games.sets (match, set_number, team_a_score, team_b_score) VALUES (v_match, 1, 21, 12);
  -- Open game without a score yet
  INSERT INTO games.match (event, created_by, a_player_1, a_player_2, b_player_1, b_player_2)
    VALUES (e_last, u_paul::text, p_paul, p_max, p_admin, p_trainer);

  ---------------------------------------------------------------------------
  -- Announcements (pinned + event-linked), reactions, comments, read status
  ---------------------------------------------------------------------------
  INSERT INTO public.announcements (id, author, title, body, pinned_until, created_at, comments_enabled) VALUES
    (v_ann1, u_admin, 'Willkommen in der Seed-Datenbank',
     'Hier ist alles eingeschaltet: Events, Spiele, Shop, Gegenstände, Challenges und mehr. Viel Spaß beim Testen!',
     now() + interval '14 days', now() - interval '2 days', true),
    (v_ann2, u_admin, 'Turniervorbereitung: noch Plätze auf der Warteliste',
     'Die Turniervorbereitung ist voll, tragt euch trotzdem ein. Bei Absagen rückt ihr automatisch nach.',
     NULL, now() - interval '1 day', true);
  UPDATE public.announcements SET event = e_tourney WHERE id = v_ann2;
  INSERT INTO public.announcement_groups (announcement, "group") VALUES (v_ann1, g_club), (v_ann2, g_club), (v_ann2, g_beginner);
  INSERT INTO public.announcement_reactions (announcement, "user", emoji) VALUES
    (v_ann1, u_paul, '👍'), (v_ann1, u_pia, '🎉'), (v_ann1, u_trainer, '💪'), (v_ann2, u_max, '👍');
  INSERT INTO public.announcement_comments (announcement, "user", comment, created_at) VALUES
    (v_ann1, u_pia, 'Super, danke!', now() - interval '1 day'),
    (v_ann1, u_paul, 'Gibt es auch Trikots im Shop?', now() - interval '20 hours');
  INSERT INTO public.announcement_reads (announcement, "user") VALUES
    (v_ann1, u_paul), (v_ann1, u_pia), (v_ann1, u_trainer), (v_ann2, u_paul);

  ---------------------------------------------------------------------------
  -- Challenges
  ---------------------------------------------------------------------------
  INSERT INTO public.challenge (id, "group", name, description, max_points_per_day, max_points_per_week,
                                start_date, end_date, category_enabled, category_options, comments_enabled, show_all_members)
  VALUES (v_challenge, g_club, 'Winter-Workout', 'Jede Trainingseinheit zählt einen Punkt.', 1, 5,
          now() - interval '14 days', now() + interval '30 days', true, ARRAY['Laufen', 'Kraft', 'Roundnet'], true, true);
  INSERT INTO public.challenge_stats (challenge, "user", count, created_at) VALUES
    (v_challenge, u_paul, 1, now() - interval '10 days'), (v_challenge, u_paul, 1, now() - interval '8 days'),
    (v_challenge, u_pia, 1, now() - interval '9 days'), (v_challenge, u_admin, 1, now() - interval '3 days'),
    (v_challenge, u_lena, 1, now() - interval '1 day');
  INSERT INTO public.challenge_stats_meta (challenge_stat, category, comment)
    SELECT id, 'Laufen', '5 km im Park' FROM public.challenge_stats WHERE challenge = v_challenge AND "user" = u_lena;

  ---------------------------------------------------------------------------
  -- Drinks, payments, vouchers, tournament costs
  ---------------------------------------------------------------------------
  INSERT INTO public.drink (id, name, price, stock, active, type) VALUES
    (v_drink, 'Apfelschorle', 1.5, 24, true, 'Drink'),
    (gen_random_uuid(), 'Wasser', 1.0, 30, true, 'Drink'),
    (gen_random_uuid(), 'Müsliriegel', 0.8, 15, true, 'Special');
  INSERT INTO public.payments ("user", "amountToPay", "paymentState", created_at)
    VALUES (u_paul, 3.0, 'Fulfilled', now() - interval '10 days') RETURNING id INTO v_payment;
  INSERT INTO public.history ("user", drink, count, payment, amount, created_at) VALUES (u_paul, v_drink, 2, v_payment, 3.0, now() - interval '11 days');
  INSERT INTO public.payments ("user", "amountToPay", "paymentState", created_at)
    VALUES (u_pia, 1.5, 'Open', now() - interval '2 days') RETURNING id INTO v_payment;
  INSERT INTO public.history ("user", drink, count, payment, amount, created_at) VALUES (u_pia, v_drink, 1, v_payment, 1.5, now() - interval '2 days');
  INSERT INTO public.vouchers ("user", total_drinks, title) VALUES (u_max, 10, '10er-Karte');
  INSERT INTO public.tournament_costs (user_id, tournament, category, description, amount, date) VALUES
    (u_admin, 'German Open', 'Startgeld', 'Team-Anmeldung', 40, current_date - 20),
    (u_admin, 'German Open', 'Fahrt', 'Bahn', 59.9, current_date - 20),
    (u_paul,  'Winter Cup',  'Startgeld', NULL, 25, current_date - 5);

  ---------------------------------------------------------------------------
  -- Shop: stock item with sizes, an open group-order round with a custom field, orders
  ---------------------------------------------------------------------------
  INSERT INTO public.shop_rounds (id, "group", name, opened_at, closes_at)
    VALUES (v_round, g_club, 'Hoodie-Sammelbestellung', now() - interval '3 days', now() + interval '7 days');
  INSERT INTO public.shop_items (id, "group", name, description, price_cents, axis1) VALUES
    (v_jersey, g_club, 'Vereinstrikot', 'Trikot aus Funktionsstoff, sofort lieferbar.', 3500, 'Größe');
  INSERT INTO public.shop_items (id, "group", name, description, price_cents, axis1, axis2, round) VALUES
    (v_hoodie, g_club, 'Hoodie', 'Wird gesammelt bestellt, Name auf dem Rücken möglich.', 4500, 'Größe', 'Farbe', v_round);
  INSERT INTO public.shop_item_variants (id, item, value1, position, stock) VALUES
    (gen_random_uuid(), v_jersey, 'S', 0, 3), (v_jersey_m, v_jersey, 'M', 1, 5), (gen_random_uuid(), v_jersey, 'L', 2, 0);
  INSERT INTO public.shop_item_variants (id, item, value1, value2, position, stock) VALUES
    (gen_random_uuid(), v_hoodie, 'M', 'Schwarz', 0, 0), (v_hoodie_l, v_hoodie, 'L', 'Schwarz', 1, 0),
    (gen_random_uuid(), v_hoodie, 'M', 'Blau', 2, 0), (gen_random_uuid(), v_hoodie, 'L', 'Blau', 3, 0);
  INSERT INTO public.shop_item_fields (item, label, kind, required, max_length, position, price_cents)
    VALUES (v_hoodie, 'Name auf dem Rücken', 'text', false, 15, 0, 500);

  INSERT INTO public.shop_orders ("group", "user", created_at, paid_at, paid_by)
    VALUES (g_club, u_paul, now() - interval '5 days', now() - interval '4 days', u_admin) RETURNING id INTO v_order;
  INSERT INTO public.shop_order_lines ("order", item, variant, item_name, variant_label, quantity, unit_price_cents)
    VALUES (v_order, v_jersey, v_jersey_m, 'Vereinstrikot', 'M', 1, 3500);
  INSERT INTO public.shop_orders ("group", "user", created_at)
    VALUES (g_club, u_pia, now() - interval '1 day') RETURNING id INTO v_order;
  INSERT INTO public.shop_order_lines ("order", item, variant, item_name, variant_label, quantity, unit_price_cents)
    VALUES (v_order, v_jersey, v_jersey_m, 'Vereinstrikot', 'M', 1, 3500);
  INSERT INTO public.shop_orders ("group", "user", round, created_at)
    VALUES (g_club, u_max, v_round, now() - interval '2 days') RETURNING id INTO v_order;
  INSERT INTO public.shop_order_lines ("order", item, variant, item_name, variant_label, quantity, unit_price_cents, fields)
    VALUES (v_order, v_hoodie, v_hoodie_l, 'Hoodie', 'L / Schwarz', 1, 5000,
            '[{"label":"Name auf dem Rücken","value":"MAX","price_cents":500}]');

  ---------------------------------------------------------------------------
  -- Bundesliga: a small fake league in the active season (Paul and Pia on the roster)
  ---------------------------------------------------------------------------
  -- A migration already creates the active season (leagues are normally fetched from Playerzone).
  SELECT id INTO v_season FROM bundesliga.seasons WHERE active;
  INSERT INTO bundesliga.leagues (season_id, name, sort, teams_page_id, refreshed_at) VALUES (v_season, '1. Liga Süd', 1, 'seed', now()) RETURNING id INTO v_league;
  INSERT INTO bundesliga.teams (league_id, pz_team_id, pz_team_version_id, name, rgx_total) VALUES
    (v_league, 't1', 't1v', 'Roundnet Club 1', 5100), (v_league, 't2', 't2v', 'Spikeball Stadt', 4900),
    (v_league, 't3', 't3v', 'Netzhelden', 4700),       (v_league, 't4', 't4v', 'Ballkünstler', 4500);
  INSERT INTO bundesliga.standings (league_id, pz_team_id, position, wins, draws, losses, sets_for, sets_against, points_for, points_against) VALUES
    (v_league, 't1', 1, 3, 0, 0, 18, 6, 480, 390), (v_league, 't2', 2, 2, 0, 1, 14, 10, 450, 420),
    (v_league, 't3', 3, 1, 0, 2, 9, 15, 400, 440),  (v_league, 't4', 4, 0, 0, 3, 5, 15, 360, 440);
  INSERT INTO bundesliga.team_players (league_id, pz_team_id, pz_player_id, name, gender, rg_index) VALUES
    (v_league, 't1', '90001', 'Alex Admin', 'male', 1450), (v_league, 't1', '90002', 'Tina Trainer', 'female', 1380),
    (v_league, 't1', '90003', 'Paul Spieler', 'male', 1300), (v_league, 't1', '90004', 'Pia Spielerin', 'female', 1250);
  INSERT INTO bundesliga.matchdays (league_id, pz_matchday_id, number) VALUES (v_league, 'md1', 1), (v_league, 'md2', 2);
  INSERT INTO bundesliga.md_groups (league_id, pz_group_id, pz_matchday_id, name, play_date, city) VALUES
    (v_league, 'mg1', 'md1', 'Gruppe A', current_date - 21, 'Karlsruhe'),
    (v_league, 'mg2', 'md2', 'Gruppe A', current_date + 14, 'München');
  INSERT INTO bundesliga.encounters (league_id, pz_game_id, pz_group_id, team1_id, team2_id, boards1, boards2, sets1, sets2, winner) VALUES
    (v_league, 'enc1', 'mg1', 't1', 't2', 3, 2, 7, 5, 1),
    (v_league, 'enc2', 'mg1', 't3', 't4', 3, 2, 6, 5, 1),
    (v_league, 'enc3', 'mg2', 't1', 't3', NULL, NULL, NULL, NULL, NULL),
    (v_league, 'enc4', 'mg2', 't2', 't4', NULL, NULL, NULL, NULL, NULL);

  ---------------------------------------------------------------------------
  -- In-app notifications for the admin
  ---------------------------------------------------------------------------
  INSERT INTO notifications.notifications ("user", topic, title, body, created_at, read_at) VALUES
    (u_admin, 'group.request.received', 'Neue Beitrittsanfrage', 'Rita Anfrage möchte Roundnet Club beitreten.', now() - interval '3 hours', NULL),
    (u_admin, 'event.comment.created', 'Neuer Kommentar', 'Paul Spieler: Bringt jemand eine Pumpe mit?', now() - interval '6 hours', NULL),
    (u_admin, 'game.added', 'Neues Spiel mit dir', 'Paul Spieler hat ein neues Spiel mit dir erstellt.', now() - interval '6 days', now() - interval '5 days');
END
$seed$;
