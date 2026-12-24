import { randomUUID } from 'node:crypto';
import { SupabaseClient } from '@supabase/supabase-js';
import { test, expect, flow } from './fixtures';
import { adminClient, ensureUser, grantUser, logPageOnFailure, signIn } from './helpers';

// "Meine Statistik" (/user/stats): own trainings and matches by calendar year.
// All data lies in last year, so the numbers don't depend on the day the test runs.
const stamp = Date.now();
const LAST_YEAR = new Date().getFullYear() - 1;
const GROUP = randomUUID();
const PEOPLE = {
  me: { email: `e2e_stats_me_${stamp}@test.com`, name: `E2E Statistik ${stamp}` },
  mate: { email: `e2e_stats_mate_${stamp}@test.com`, name: `Mia Mitspiel ${stamp}` },
  rival1: { email: `e2e_stats_r1_${stamp}@test.com`, name: `Gero Gegner ${stamp}` },
  rival2: { email: `e2e_stats_r2_${stamp}@test.com`, name: `Gina Gegner ${stamp}` },
};

let admin: SupabaseClient;
const userIds: Record<string, string> = {};
const eventIds: string[] = [];
const matchIds: string[] = [];

test.describe.configure({ mode: 'serial' });

test.describe('Meine Statistik', () => {
  test.beforeAll(async () => {
    admin = adminClient();
    for (const [key, person] of Object.entries(PEOPLE)) {
      userIds[key] = await ensureUser(admin, person.email, person.name);
    }
    await grantUser(admin, userIds.me, { feats: ['events', 'games'] });
    await seedTrainings();
    await seedMatches();
  });

  test.afterEach(async ({ page }, testInfo) => logPageOnFailure(page, testInfo));

  test.afterAll(async () => {
    await admin.schema('games').from('sets').delete().in('match', matchIds);
    await admin.schema('games').from('match').delete().in('id', matchIds);
    await admin.from('events').delete().in('id', eventIds);
    await admin.from('event_group').delete().eq('id', GROUP);
    for (const id of Object.values(userIds)) await admin.auth.admin.deleteUser(id);
  });

  test(
    'a user sees their trainings and matches of last year @mobile',
    { annotation: flow('profile.stats') },
    async ({ page }) => {
      await signIn(page, PEOPLE.me.email);
      await page.goto('/user');
      const main = page.getByRole('main');
      await main.getByRole('link', { name: 'Meine Statistik' }).click();
      await expect(page).toHaveURL(/\/user\/stats$/);

      // The running year is empty and offers to enter a match.
      await expect(main.getByText(`Noch keine Trainings in ${LAST_YEAR + 1}`)).toBeVisible();
      await main.getByRole('button', { name: 'Spiel eintragen' }).click();
      await expect(page.getByRole('dialog')).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(page.getByRole('dialog')).toBeHidden();

      await main.getByRole('radio', { name: String(LAST_YEAR) }).click();
      await expect(main.getByRole('img', { name: /Januar 0, Februar 0, März 3, April 0/ })).toBeVisible();
      await expect(main.getByText('3 Wochen', { exact: true })).toBeVisible();
      await expect(main.getByText('am häufigsten, 2 Mal')).toBeVisible();

      await expect(main.getByText('67 %', { exact: true })).toBeVisible();
      await expect(main.getByText('gewonnen, 2 von 3 gewerteten Spielen')).toBeVisible();
      await expect(main.getByText(PEOPLE.mate.name)).toBeVisible();
      await expect(main.getByText('Bester Partner')).toBeVisible();
      await expect(main.getByText('Häufigster Gegner')).toBeVisible();
      // Two wins in three matches: nobody is a toughest opponent.
      await expect(main.getByText('Angstgegner')).toHaveCount(0);
    }
  );
});

/** Three trainings in three weeks in a row, two of them with the same title. */
async function seedTrainings() {
  await admin
    .from('event_group')
    .insert({ id: GROUP, name: `E2E Statistik ${stamp}`, access: 'hidden' })
    .throwOnError();
  // Names of others are only visible to members of a group.
  await admin.from('group_user_mapping').insert({ user: userIds.me, group: GROUP, role: 'user' }).throwOnError();
  const trainings = [
    { day: '05', title: `Vereinstraining ${stamp}` },
    { day: '12', title: `Techniktraining ${stamp}` },
    { day: '19', title: `Vereinstraining ${stamp}` },
  ];
  for (const { day, title } of trainings) {
    const id = randomUUID();
    eventIds.push(id);
    await admin
      .from('events')
      .insert({
        id,
        title,
        description: '',
        group: GROUP,
        startingDateTime: `${LAST_YEAR}-03-${day}T18:00:00Z`,
        endDateTime: `${LAST_YEAR}-03-${day}T20:00:00Z`,
      })
      .throwOnError();
    await admin
      .from('event_attendance_user_mapping')
      .insert({ user: userIds.me, event: id, state: 'Attending' })
      .throwOnError();
  }
}

/** Two wins and one loss with the same partner against the same opponents. */
async function seedMatches() {
  const { data } = await admin
    .schema('games')
    .from('players')
    .select('player, linked_user_id')
    .in('linked_user_id', Object.values(userIds))
    .throwOnError();
  const playerOf = (key: string) => data!.find((row) => row.linked_user_id === userIds[key])!.player as string;
  for (const [ownScore, otherScore] of [
    [21, 15],
    [21, 18],
    [12, 21],
  ]) {
    const { data: matchId } = await admin
      .schema('games')
      .rpc('add_match_with_sets', {
        player_1a: playerOf('me'),
        player_1a_level: null,
        player_2a: playerOf('mate'),
        player_2a_level: null,
        player_1b: playerOf('rival1'),
        player_1b_level: null,
        player_2b: playerOf('rival2'),
        player_2b_level: null,
        match_sets: [{ team_a_score: ownScore, team_b_score: otherScore }],
        rated: true,
        is_public: true,
        player_names: {},
      })
      .throwOnError();
    matchIds.push(matchId as string);
  }
  await admin
    .schema('games')
    .from('match')
    .update({ created_at: `${LAST_YEAR}-05-04T18:00:00Z` })
    .in('id', matchIds)
    .throwOnError();
}
