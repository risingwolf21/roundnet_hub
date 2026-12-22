import { randomUUID } from 'node:crypto';
import { Page } from '@playwright/test';
import { SupabaseClient } from '@supabase/supabase-js';
import { test, expect, flow } from './fixtures';
import { adminClient, ensureUser, grantUser, logPageOnFailure, signIn } from './helpers';

// Games: enter a 2v2 match with sets, then find it in the list, the match page, the
// leaderboard and a player's game history.
const stamp = Date.now();
const P = {
  ME: { email: `e2e_gm_me_${stamp}@test.com`, name: `E2E Spielerin Eins ${stamp}` },
  MATE: { email: `e2e_gm_mate_${stamp}@test.com`, name: `E2E Partner Zwei ${stamp}` },
  OPP1: { email: `e2e_gm_opp1_${stamp}@test.com`, name: `E2E Gegner Drei ${stamp}` },
  OPP2: { email: `e2e_gm_opp2_${stamp}@test.com`, name: `E2E Gegner Vier ${stamp}` },
};

let admin: SupabaseClient;
const ids: Record<string, string> = {};
let matchId = '';
const GROUP = randomUUID();
const EVENT = randomUUID();
const CONST_EVENT = randomUUID();
const GUEST = `Gina${stamp}`;
const UNAUTHORIZED = 'Halt!';

/** Adds a new guest through the guest sheet (submitted with Enter, so it works whether or not a guest of that name exists). */
async function addGuest(page: Page, name: string, options: { index?: string; gender?: string } = {}) {
  await page.getByRole('button', { name: 'Gast hinzufügen' }).click();
  const sheet = page.getByRole('dialog', { name: 'Gast hinzufügen' });
  if (options.gender) await sheet.getByRole('radio', { name: options.gender }).click();
  if (options.index) await sheet.getByLabel('Index', { exact: true }).fill(options.index);
  await sheet.getByLabel('Name eines Gasts').fill(name);
  await sheet.getByLabel('Name eines Gasts').press('Enter');
  await expect(sheet).toBeHidden();
}

async function pickPlayer(page: Page, slot: number, name: string) {
  const dialog = page.getByRole('dialog', { name: 'Spiel erstellen' });
  await dialog.locator('[data-slot="item"]').nth(slot).click();
  const picker = page.getByRole('dialog').last();
  await picker.getByRole('searchbox').fill(name);
  await picker.getByText(name, { exact: true }).click();
  await expect(dialog.getByText(name, { exact: true })).toBeVisible();
}

test.describe.configure({ mode: 'serial' });

test.describe('Spiele', () => {
  test.beforeAll(async () => {
    admin = adminClient();
    for (const [k, u] of Object.entries(P)) {
      ids[k] = await ensureUser(admin, u.email, u.name);
      await grantUser(admin, ids[k], { feats: ['games'] });
    }
    // An event of a group with games, for the event's "Spiele" tab.
    await admin
      .from('event_group')
      .upsert({ id: GROUP, name: `E2E Spiele Gruppe ${stamp}`, access: 'hidden' })
      .throwOnError();
    await admin
      .from('group_features')
      .insert([
        { group: GROUP, feature: 'events' },
        { group: GROUP, feature: 'games' },
      ])
      .throwOnError();
    await admin
      .from('group_user_mapping')
      .upsert(Object.values(ids).map((user) => ({ user, group: GROUP, role: 'user' })))
      .throwOnError();
    await admin
      .from('events')
      .insert({
        id: EVENT,
        title: `E2E Spieleabend ${stamp}`,
        description: '—',
        group: GROUP,
        startingDateTime: new Date(Date.now() - 36e5).toISOString(),
        endDateTime: new Date(Date.now() + 36e5).toISOString(),
      })
      .throwOnError();
  });

  test.afterEach(async ({ page }, testInfo) => logPageOnFailure(page, testInfo));

  test('a player enters a 2v2 match with its sets', { annotation: flow('games.report') }, async ({ page }) => {
    await signIn(page, P.ME.email);
    await page.goto('/matches/list');
    await page.getByRole('button', { name: 'Spiel eintragen' }).click();
    const dialog = page.getByRole('dialog', { name: 'Spiel erstellen' });
    await expect(dialog).toBeVisible();
    // Slot 0 (Team A, player 1) is the signed-in player.
    await pickPlayer(page, 1, P.OPP1.name);
    await pickPlayer(page, 2, P.MATE.name);
    await pickPlayer(page, 3, P.OPP2.name);

    const scores = dialog.locator('input[type="number"]');
    if ((await scores.count()) < 2) await dialog.getByRole('button', { name: /Satz/ }).first().click();
    await scores.nth(0).fill('21');
    await scores.nth(1).fill('15');
    await dialog.getByRole('button', { name: 'Speichern' }).click();

    await expect
      .poll(async () => {
        const { data } = await admin
          .schema('games')
          .from('match')
          .select('id')
          .order('created_at', { ascending: false })
          .limit(5);
        for (const m of (data ?? []) as { id: string }[]) {
          const { data: sets } = await admin
            .schema('games')
            .from('sets')
            .select('team_a_score, team_b_score')
            .eq('match', m.id);
          if (
            (sets ?? []).some(
              (s) =>
                (s as { team_a_score: number }).team_a_score === 21 &&
                (s as { team_b_score: number }).team_b_score === 15
            )
          ) {
            matchId = m.id;
            return true;
          }
        }
        return false;
      })
      .toBe(true);
  });

  test(
    'the match shows up in the list and opens its page',
    { annotation: flow('games.list', 'games.detail') },
    async ({ page }) => {
      await signIn(page, P.MATE.email);
      await page.goto('/matches/list');
      // Rows show "Lastname / Lastname" per team (the e2e users' last name is the stamp) and the set scores.
      const row = page.locator('[data-slot="item"]', { hasText: String(stamp) }).first();
      await expect(row).toContainText('21');
      await expect(row).toContainText('15');
      await row.click();
      await expect(page).toHaveURL(new RegExp(`/matches/${matchId}`));
      await expect(page.getByText('Sätze')).toBeVisible();
      await expect(page.getByText(P.OPP1.name.split(' ')[0], { exact: false }).first()).toBeVisible();
    }
  );

  test(
    'players without constellation rights see no leaderboard, unless the tenant opens it to everyone',
    { annotation: flow('games.leaderboard.access') },
    async ({ page }) => {
      await signIn(page, P.MATE.email);
      await page.goto('/matches/leaderboard');
      await expect(page.getByRole('heading', { name: UNAUTHORIZED })).toBeVisible();
      await expect(page.getByText(/Du bist noch vorläufig/)).toBeHidden();

      // app_config ranking_public = 'true' (set per tenant) shows it to every player.
      await admin.from('app_config').upsert({ key: 'ranking_public', value: 'true' }).throwOnError();
      try {
        await page.reload();
        await page.goto('/matches/leaderboard');
        await expect(page.getByText(/Du bist noch vorläufig/)).toBeVisible();
      } finally {
        await admin.from('app_config').delete().eq('key', 'ranking_public');
      }
    }
  );

  test(
    'the leaderboard lists the players and opens a game history',
    { annotation: flow('games.leaderboard', 'games.history') },
    async ({ page }) => {
      // The ranking is for people who build constellations (and game admins).
      await grantUser(admin, ids.ME, { perms: ['constellations.use'] });
      await signIn(page, P.ME.email);
      await page.goto('/matches/leaderboard');
      // After one rated match everyone is still provisional: listed without a rank, and no index number anywhere.
      await expect(page.getByText(/Du bist noch vorläufig/)).toBeVisible();
      const mine = page.locator('[data-slot="item"]', { hasText: P.ME.name }).first();
      await expect(mine).toBeVisible();
      await mine.click();
      const history = page.getByRole('dialog');
      await expect(history.locator('[data-slot="item"]', { hasText: String(stamp) }).first()).toBeVisible();
      // Each game shows which way it moved the player, never the points.
      await expect(
        history.getByRole('img', { name: 'Dieses Spiel hat dich nach oben gebracht' }).first()
      ).toBeVisible();
    }
  );

  test(
    'five rated matches give a rank within the category',
    { annotation: flow('games.ranking') },
    async ({ page }) => {
      // Four more won matches through the same RPC as the app (service role passes its participant check).
      const player = async (userId: string) =>
        (
          (await admin.schema('games').from('players').select('player').eq('linked_user_id', userId).single()).data as {
            player: string;
          }
        ).player;
      const [me, mate, opp1, opp2] = await Promise.all([ids.ME, ids.MATE, ids.OPP1, ids.OPP2].map(player));
      for (let i = 0; i < 4; i++) {
        await admin
          .schema('games')
          .rpc('add_match_with_sets', {
            player_1a: me,
            player_1a_level: null,
            player_2a: mate,
            player_2a_level: null,
            player_1b: opp1,
            player_1b_level: null,
            player_2b: opp2,
            player_2b_level: null,
            match_sets: [{ team_a_score: 21, team_b_score: 10 }],
          })
          .throwOnError();
      }

      await signIn(page, P.ME.email);
      await page.goto('/matches/leaderboard');
      await expect(page.getByText('Dein Rang')).toBeVisible();
      await expect(page.getByRole('radio', { name: 'Open' })).toHaveAttribute('aria-checked', 'true');
      await expect(page.getByText(/von \d+ platzierten Spieler/)).toBeVisible();
      await expect(page.getByRole('img', { name: 'Form der letzten 30 Tage: steigend' }).first()).toBeVisible();
    }
  );

  test("a match is booked on the players' own player records", { annotation: flow('games.report') }, async () => {
    // New accounts have a random player id linked via linked_user_id — the match must be booked
    // on that real player, not on a ghost guest created for the user id.
    const { data } = await admin.schema('games').from('match').select('a_player_1').eq('id', matchId).single();
    const { data: me } = await admin
      .schema('games')
      .from('players')
      .select('player')
      .eq('linked_user_id', ids.ME)
      .single();
    expect((data as { a_player_1: string }).a_player_1).toBe((me as { player: string }).player);
    // No ghost guest players (player = user id, unlinked) were created…
    const { data: ghosts } = await admin
      .schema('games')
      .from('players')
      .select('player')
      .in('player', Object.values(ids));
    expect(ghosts ?? []).toEqual([]);
    // …and the other participants got the "new game" notification (user ids, not player ids).
    await expect
      .poll(async () => {
        const { data: n } = await admin
          .schema('notifications')
          .from('notifications')
          .select('user')
          .eq('topic', 'game.added')
          .eq('user', ids.MATE);
        return (n ?? []).length;
      })
      .toBeGreaterThan(0);
  });

  test(
    "a match entered from an event shows up in the event's games tab",
    { annotation: flow('events.matches') },
    async ({ page }) => {
      await signIn(page, P.ME.email);
      await page.goto(`/training/event/${EVENT}`);
      await page.getByRole('tab', { name: /^Spiele\s*0$/ }).click();
      await expect(page.getByText('Noch keine Spiele', { exact: true })).toBeVisible();
      await page.getByRole('tabpanel').getByRole('button').first().click();
      await pickPlayer(page, 1, P.OPP1.name);
      await pickPlayer(page, 2, P.MATE.name);
      await pickPlayer(page, 3, P.OPP2.name);
      const dialog = page.getByRole('dialog', { name: 'Spiel erstellen' });
      const scores = dialog.locator('input[type="number"]');
      await scores.nth(0).fill('19');
      await scores.nth(1).fill('21');
      await dialog.getByRole('button', { name: 'Speichern' }).click();

      await expect
        .poll(async () => (await admin.schema('games').from('match').select('id').eq('event', EVENT)).data?.length)
        .toBe(1);
      await page.reload();
      await page.getByRole('tab', { name: /^Spiele\s*1$/ }).click();
      await expect(page.getByRole('tabpanel').locator('[data-slot="item"]').first()).toContainText('19');
    }
  );

  test(
    'a trainer generates constellations for the attendees and saves the round',
    { annotation: flow('events.constellations') },
    async ({ page }) => {
      await grantUser(admin, ids.ME, { perms: ['event.create.constellations'] });
      await admin
        .from('events')
        .insert({
          id: CONST_EVENT,
          title: `E2E Konstellationen ${stamp}`,
          description: '—',
          group: GROUP,
          constellations_enabled: true,
          startingDateTime: new Date(Date.now() - 36e5).toISOString(),
          endDateTime: new Date(Date.now() + 36e5).toISOString(),
        })
        .throwOnError();
      await admin
        .from('event_attendance_user_mapping')
        .insert(Object.values(ids).map((user) => ({ event: CONST_EVENT, user, state: 'Attending' })))
        .throwOnError();

      await signIn(page, P.ME.email);
      await page.goto(`/training/event/${CONST_EVENT}`);
      await page.getByRole('button', { name: 'Konstellationen erstellen' }).click();
      const dialog = page.getByRole('dialog', { name: 'Konstellationen' });
      await expect(dialog.getByText('Netz 1')).toBeVisible();
      await dialog.getByRole('button', { name: 'Neu mischen', exact: true }).click();
      await expect(dialog.getByText('Netz 1')).toBeVisible();
      await dialog.getByRole('button', { name: 'Runde 1 speichern' }).click();

      await expect(page.getByText('Runde 1 gespeichert')).toBeVisible();
      await expect(dialog.getByRole('radio', { name: 'Runde 1 ✓' })).toBeVisible();
      await expect(dialog.getByRole('button', { name: 'Runde 2 speichern' })).toBeVisible();
      await expect
        .poll(
          async () => (await admin.schema('games').from('match').select('id').eq('event', CONST_EVENT)).data?.length
        )
        .toBeGreaterThan(0);
    }
  );

  test(
    'constellations outside of a training: typed-in guests, a published round creates their matches and can be deleted',
    { annotation: flow('events.constellations.page') },
    async ({ page }) => {
      await grantUser(admin, ids.ME, { perms: ['constellations.use'] });

      await signIn(page, P.ME.email);
      await page.goto('/constellations');
      for (const name of ['Anna', 'Ben', 'Cleo', 'Dave']) await addGuest(page, name);
      await expect(page.getByText('Netz 1')).toBeVisible();
      await page.getByRole('button', { name: 'Neu mischen', exact: true }).click();
      await page.getByRole('button', { name: 'Runde 1 speichern' }).click();
      await expect(page.getByRole('radio', { name: 'Runde 1 ✓' })).toBeVisible();

      await page.reload();
      await expect(page.getByRole('radio', { name: 'Runde 1 ✓' })).toBeVisible();
      await expect(page.getByRole('button', { name: 'Runde 2 speichern' })).toBeVisible();

      // Saving keeps the round on the device; publishing creates its matches after confirming.
      await page.getByRole('radio', { name: 'Runde 1 ✓' }).click();
      await page.getByRole('button', { name: 'Runde 1 veröffentlichen' }).click();
      await page
        .getByRole('dialog', { name: 'Runde 1 veröffentlichen?' })
        .getByRole('button', { name: 'Veröffentlichen' })
        .click();
      await expect(page.getByRole('button', { name: 'Runde 1 veröffentlichen' })).toBeHidden();
      await expect
        .poll(
          async () =>
            (
              await admin
                .schema('games')
                .from('match')
                .select('id')
                .eq('created_by', ids.ME)
                .is('event', null)
                .neq('id', matchId || randomUUID())
            ).data?.length
        )
        .toBe(1);

      // A round published by mistake is deleted with its matches.
      await page.getByRole('button', { name: 'Runde 1 löschen' }).click();
      await page.getByRole('dialog', { name: 'Runde 1 löschen?' }).getByRole('button', { name: 'Löschen' }).click();
      await expect(page.getByRole('button', { name: 'Runde 1 speichern' })).toBeVisible();
      await expect
        .poll(
          async () =>
            (
              await admin
                .schema('games')
                .from('match')
                .select('id')
                .eq('created_by', ids.ME)
                .is('event', null)
                .neq('id', matchId || randomUUID())
            ).data?.length
        )
        .toBe(0);
    }
  );

  test(
    'constellations: an index can be typed and set opponents always play against each other',
    { annotation: flow('events.constellations.opponents') },
    async ({ page }) => {
      await grantUser(admin, ids.ME, { perms: ['constellations.use'] });
      await signIn(page, P.ME.email);
      await page.goto('/constellations');
      await page.evaluate(() => localStorage.removeItem('constellations.session'));
      await page.reload();
      for (const name of ['Olga', 'Paul', 'Quinn', 'Rosa']) await addGuest(page, name);

      const index = page.getByRole('spinbutton', { name: 'Index von Olga' });
      await index.fill('1500');
      await index.press('Enter');
      await expect(index).toHaveValue('1500');

      await page.getByRole('switch', { name: 'Gegner festlegen' }).click();
      await page.getByRole('combobox', { name: 'Gegner 1' }).click();
      await page.getByRole('option', { name: 'Olga' }).click();
      await page.getByRole('combobox', { name: 'Gegner 2' }).click();
      await page.getByRole('option', { name: 'Paul' }).click();
      await page.getByRole('button', { name: 'Gegner hinzufügen' }).click();
      await expect(page.getByText('Olga + Paul')).toBeVisible();

      // Olga and Paul end up on different sides of the net, however often the round is shuffled.
      const firstTeam = page
        .getByRole('list', { name: 'Spiele' })
        .getByRole('listitem')
        .first()
        .locator('.grid > div')
        .first();
      for (let i = 0; i < 4; i++) {
        const team = await firstTeam.innerText();
        expect(team.includes('Olga')).not.toBe(team.includes('Paul'));
        await page.getByRole('button', { name: 'Neu mischen', exact: true }).click();
      }
    }
  );

  test(
    'constellations: a fixed team plays against the fixed opponent of one of its players',
    { annotation: flow('events.constellations.opponents') },
    async ({ page }) => {
      await grantUser(admin, ids.ME, { perms: ['constellations.use'] });
      await signIn(page, P.ME.email);
      await page.goto('/constellations');
      await page.evaluate(() => localStorage.removeItem('constellations.session'));
      await page.reload();
      for (const name of ['Sara', 'Tim', 'Uwe', 'Vera']) await addGuest(page, name);

      await page.getByRole('switch', { name: 'Feste Teams' }).click();
      await page.getByRole('combobox', { name: 'Spieler 1' }).click();
      await page.getByRole('option', { name: 'Sara' }).click();
      await page.getByRole('combobox', { name: 'Spieler 2' }).click();
      await page.getByRole('option', { name: 'Tim' }).click();
      await page.getByRole('button', { name: 'Team hinzufügen' }).click();

      await page.getByRole('switch', { name: 'Gegner festlegen' }).click();
      await page.getByRole('combobox', { name: 'Gegner 1' }).click();
      await page.getByRole('option', { name: 'Sara' }).click();
      // Her teammate can't be her opponent.
      await page.getByRole('combobox', { name: 'Gegner 2' }).click();
      await expect(page.getByRole('option', { name: 'Tim' })).toHaveCount(0);
      await page.getByRole('option', { name: 'Uwe' }).click();
      await page.getByRole('button', { name: 'Gegner hinzufügen' }).click();
      await expect(page.getByText('Sara + Uwe')).toBeVisible();

      const firstTeam = page
        .getByRole('list', { name: 'Spiele' })
        .getByRole('listitem')
        .first()
        .locator('.grid > div')
        .first();
      for (let i = 0; i < 4; i++) {
        const team = await firstTeam.innerText();
        expect(team.includes('Sara')).toBe(team.includes('Tim'));
        expect(team.includes('Sara')).not.toBe(team.includes('Uwe'));
        await page.getByRole('button', { name: 'Neu mischen', exact: true }).click();
      }
    }
  );

  test(
    'on a phone the constellations buttons sit right above the tab bar @mobile',
    { annotation: flow('events.constellations.page') },
    async ({ page }, testInfo) => {
      test.skip(testInfo.project.name !== 'mobile', 'phone layout only');
      await grantUser(admin, ids.ME, { perms: ['constellations.use'] });
      await signIn(page, P.ME.email);
      await page.goto('/constellations');
      const footer = page.getByRole('button', { name: 'Runde 1 speichern' }).locator('xpath=../..');
      const tabBar = page.getByRole('navigation', { name: 'Hauptnavigation' });
      await expect(footer).toBeVisible();
      // The footer used to float a tab bar's height above it (sticky offset added on top of #page-scroll's padding).
      await expect
        .poll(async () => Math.round((await footer.boundingBox())!.y + (await footer.boundingBox())!.height))
        .toBe(Math.round((await tabBar.boundingBox())!.y));
    }
  );

  test(
    'guests in a training: added with index and gender, back on reopen, and offered again in the player picker',
    { annotation: flow('events.constellations.guests') },
    async ({ page }) => {
      await grantUser(admin, ids.ME, { perms: ['event.create.constellations', 'constellations.use'] });

      await signIn(page, P.ME.email);
      await page.goto(`/training/event/${CONST_EVENT}`);
      await page.getByRole('button', { name: 'Konstellationen erstellen' }).click();
      const dialog = page.getByRole('dialog', { name: 'Konstellationen' });
      await expect(dialog.getByRole('button', { name: 'Runde 2 speichern' })).toBeVisible();

      await addGuest(page, GUEST, { gender: 'Weiblich', index: '1180' });
      await dialog.getByRole('button', { name: `${GUEST} spielt sicher` }).click();
      await dialog.getByRole('button', { name: 'Runde 2 speichern' }).click();
      await expect(page.getByText('Runde 2 gespeichert')).toBeVisible();

      // The guest player is created with the picked gender and the typed start index, and never joins the attendance.
      await expect
        .poll(
          async () =>
            (
              await admin
                .schema('games')
                .from('players')
                .select('gender, start_hub_index')
                .eq('display_name', GUEST)
                .is('linked_user_id', null)
            ).data
        )
        .toEqual([{ gender: 'w', start_hub_index: 1180 }]);
      const { data: attendance } = await admin
        .from('event_attendance_user_mapping')
        .select('user')
        .eq('event', CONST_EVENT);
      expect(attendance).toHaveLength(Object.keys(ids).length);

      // Reopening the dialog brings the guest back into the list.
      await page.reload();
      await page.getByRole('button', { name: 'Konstellationen erstellen' }).click();
      await expect(dialog.getByRole('switch', { name: `${GUEST} spielt mit` })).toBeVisible();

      // On the constellations page the guest can be picked again instead of being typed in.
      await page.goto('/constellations');
      await page.getByRole('button', { name: 'Spieler hinzufügen' }).click();
      const picker = page.getByRole('dialog', { name: 'Spieler auswählen' });
      await picker.getByPlaceholder('Name suchen').fill(GUEST);
      await picker.getByRole('checkbox', { name: new RegExp(GUEST) }).click();
      await picker.getByRole('button', { name: '1 Spieler hinzufügen' }).click();
      await expect(page.getByRole('switch', { name: `${GUEST} spielt mit` })).toBeVisible();
    }
  );

  test(
    'a new guest gets the skill level picked while entering a match',
    { annotation: flow('games.report.guest') },
    async ({ page }) => {
      await grantUser(admin, ids.ME, { perms: ['games.create.guest-player'] });
      const guest = `Gustav${stamp}`;
      await signIn(page, P.ME.email);
      await page.goto('/matches/list');
      await page.getByRole('button', { name: 'Spiel eintragen' }).click();
      const dialog = page.getByRole('dialog', { name: 'Spiel erstellen' });
      await dialog.locator('[data-slot="item"]').nth(1).click();
      await page.getByRole('dialog').last().getByRole('button', { name: 'Erstellen', exact: true }).click();
      const create = page.getByRole('dialog', { name: 'Gastspieler erstellen' });
      await create.locator('#name').fill(guest);
      await create.getByRole('combobox', { name: 'Spielstärke' }).click();
      await page.getByRole('option', { name: 'Advanced' }).click();
      await create.getByRole('button', { name: 'Speichern' }).click();
      await expect(dialog.getByText(guest, { exact: true })).toBeVisible();
      await pickPlayer(page, 2, P.MATE.name);
      await pickPlayer(page, 3, P.OPP2.name);

      const scores = dialog.locator('input[type="number"]');
      if ((await scores.count()) < 2) await dialog.getByRole('button', { name: /Satz/ }).first().click();
      await scores.nth(0).fill('21');
      await scores.nth(1).fill('12');
      await dialog.getByRole('button', { name: 'Speichern' }).click();

      // The guest player is created with the picked level, which sets their start index.
      await expect
        .poll(
          async () =>
            (
              await admin
                .schema('games')
                .from('players')
                .select('start_level')
                .eq('display_name', guest)
                .is('linked_user_id', null)
            ).data
        )
        .toEqual([{ start_level: 'advanced' }]);
    }
  );

  test.afterAll(async () => {
    try {
      if (matchId) {
        await admin.schema('games').from('sets').delete().eq('match', matchId);
        await admin.schema('games').from('match').delete().eq('id', matchId);
      }
      await admin.from('event_attendance_user_mapping').delete().eq('event', CONST_EVENT);
      const { data: em } = await admin.schema('games').from('match').select('id').in('event', [EVENT, CONST_EVENT]);
      for (const m of (em ?? []) as { id: string }[]) {
        await admin.schema('games').from('sets').delete().eq('match', m.id);
        await admin.schema('games').from('match').delete().eq('id', m.id);
      }
      await admin.schema('games').from('players').delete().eq('display_name', GUEST).is('linked_user_id', null);
      await admin.from('events').delete().in('id', [EVENT, CONST_EVENT]);
      await admin.from('group_user_mapping').delete().eq('group', GROUP);
      await admin.from('group_features').delete().eq('group', GROUP);
      await admin.from('event_group').delete().eq('id', GROUP);
      // Matches of the constellations page and the guest players they created.
      const { data: pageMatches } = await admin
        .schema('games')
        .from('match')
        .select('id, a_player_1, a_player_2, b_player_1, b_player_2')
        .eq('created_by', ids.ME)
        .is('event', null);
      for (const m of (pageMatches ?? []) as {
        id: string;
        a_player_1: string;
        a_player_2: string;
        b_player_1: string;
        b_player_2: string;
      }[]) {
        await admin.schema('games').from('sets').delete().eq('match', m.id);
        await admin.schema('games').from('match').delete().eq('id', m.id);
        await admin
          .schema('games')
          .from('players')
          .delete()
          .in('player', [m.a_player_1, m.a_player_2, m.b_player_1, m.b_player_2])
          .is('linked_user_id', null);
      }
      // Ghost guest players created by add_match_with_sets (player id = user id, unlinked).
      const { data: ghostMatches } = await admin
        .schema('games')
        .from('match')
        .select('id')
        .or(
          Object.values(ids)
            .map((id) => `a_player_1.eq.${id},a_player_2.eq.${id},b_player_1.eq.${id},b_player_2.eq.${id}`)
            .join(',')
        );
      for (const m of (ghostMatches ?? []) as { id: string }[]) {
        await admin.schema('games').from('sets').delete().eq('match', m.id);
        await admin.schema('games').from('match').delete().eq('id', m.id);
      }
      await admin.schema('games').from('players').delete().in('player', Object.values(ids));
      for (const id of Object.values(ids)) {
        await admin.from('user_direct_grants').delete().eq('user', id);
        await admin.auth.admin.deleteUser(id);
      }
    } catch {
      // best-effort
    }
  });
});
