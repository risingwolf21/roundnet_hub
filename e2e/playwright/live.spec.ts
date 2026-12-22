import { randomUUID } from 'node:crypto';
import { Page } from '@playwright/test';
import { SupabaseClient } from '@supabase/supabase-js';
import { test, expect, flow } from './fixtures';
import { adminClient, ensureUser, grantGroup, grantUser, logPageOnFailure, signIn } from './helpers';

// Live updates (Supabase Realtime): a change made elsewhere (here: through the service-role client,
// standing in for another user) shows up on an open page without a reload.
const stamp = Date.now();
const P = {
  ME: { email: `e2e_live_me_${stamp}@test.com`, name: `E2E Live Eins ${stamp}` },
  MATE: { email: `e2e_live_mate_${stamp}@test.com`, name: `E2E Live Zwei ${stamp}` },
  OPP1: { email: `e2e_live_opp1_${stamp}@test.com`, name: `E2E Live Drei ${stamp}` },
  OPP2: { email: `e2e_live_opp2_${stamp}@test.com`, name: `E2E Live Vier ${stamp}` },
};

let admin: SupabaseClient;
const ids: Record<string, string> = {};
const players: Record<string, string> = {};
const matchIds: string[] = [];
const GROUP = randomUUID();
const EVENT = randomUUID();

/**
 * Resolves once the page's live channel `name` is subscribed on the server. Changes made before that
 * are not delivered, so a test must wait for it before writing. Call before navigating.
 */
function liveReady(page: Page, name: string) {
  return new Promise<void>((resolve) => {
    page.on('websocket', (ws) => {
      ws.on('framereceived', ({ payload }) => {
        // Phoenix frames are JSON objects (vsn 1) or arrays [join_ref, ref, topic, event, payload] (vsn 2).
        let msg: unknown;
        try {
          msg = JSON.parse(typeof payload === 'string' ? payload : payload.toString());
        } catch {
          return;
        }
        const [topic, event, body] = Array.isArray(msg)
          ? [msg[2], msg[3], msg[4]]
          : [(msg as any)?.topic, (msg as any)?.event, (msg as any)?.payload];
        // The server confirms the Postgres Changes part with a system message once it listens.
        if (
          typeof topic === 'string' &&
          topic.startsWith(`realtime:live:${name}:`) &&
          event === 'system' &&
          body?.extension === 'postgres_changes' &&
          body?.status === 'ok'
        )
          resolve();
      });
    });
  });
}

const addMatch = async (event: string | null, a: number, b: number) => {
  const { data, error } = await admin.schema('games').rpc('add_match_with_sets', {
    player_1a: players.ME,
    player_1a_level: null,
    player_2a: players.MATE,
    player_2a_level: null,
    player_1b: players.OPP1,
    player_1b_level: null,
    player_2b: players.OPP2,
    player_2b_level: null,
    match_sets: [{ team_a_score: a, team_b_score: b }],
    event,
    rated: false,
    is_public: true,
    player_names: {},
  });
  if (error) throw error;
  matchIds.push(data as string);
  return data as string;
};

test.describe.configure({ mode: 'serial' });

test.describe('Live-Aktualisierung', () => {
  test.beforeAll(async () => {
    admin = adminClient();
    for (const [k, u] of Object.entries(P)) {
      ids[k] = await ensureUser(admin, u.email, u.name);
      await grantUser(admin, ids[k], { feats: ['games'] });
      const { data } = await admin
        .schema('games')
        .from('players')
        .select('player')
        .eq('linked_user_id', ids[k])
        .single();
      players[k] = (data as { player: string }).player;
    }
    await admin
      .from('event_group')
      .upsert({ id: GROUP, name: `E2E Live Gruppe ${stamp}`, access: 'hidden' })
      .throwOnError();
    await grantGroup(admin, GROUP, { feats: ['events', 'games'] });
    await admin
      .from('group_user_mapping')
      .upsert(Object.values(ids).map((user) => ({ user, group: GROUP, role: 'user' })))
      .throwOnError();
    await admin
      .from('events')
      .insert({
        id: EVENT,
        title: `E2E Live Training ${stamp}`,
        description: '—',
        group: GROUP,
        startingDateTime: new Date(Date.now() - 36e5).toISOString(),
        endDateTime: new Date(Date.now() + 36e5).toISOString(),
      })
      .throwOnError();
  });

  test.afterEach(async ({ page }, testInfo) => logPageOnFailure(page, testInfo));

  test(
    'a removed feature locks the open page right away, and comes back when granted again',
    { annotation: flow('grants.live') },
    async ({ page }) => {
      await grantUser(admin, ids.ME, { feats: ['drinks'] });
      const ready = liveReady(page, 'grants');
      await signIn(page, P.ME.email);
      await page.goto('/drinks/list');
      await ready;
      await expect(page.getByText('Feature nicht freigeschaltet')).toHaveCount(0);

      await admin
        .from('user_direct_grants')
        .delete()
        .eq('user', ids.ME)
        .eq('kind', 'feat')
        .eq('key', 'drinks')
        .throwOnError();
      await expect(page.getByText('Feature nicht freigeschaltet')).toBeVisible();

      await grantUser(admin, ids.ME, { feats: ['drinks'] });
      await expect(page.getByText('Feature nicht freigeschaltet')).toHaveCount(0);
    }
  );

  test(
    'a feature removed from the group locks the open page right away',
    { annotation: flow('grants.live') },
    async ({ page }) => {
      await admin
        .from('user_direct_grants')
        .delete()
        .eq('user', ids.ME)
        .eq('kind', 'feat')
        .eq('key', 'drinks')
        .throwOnError();
      await grantGroup(admin, GROUP, { feats: ['drinks'] });
      const ready = liveReady(page, 'grants');
      await signIn(page, P.ME.email);
      await page.goto('/drinks/list');
      await ready;
      await expect(page.getByText('Feature nicht freigeschaltet')).toHaveCount(0);

      await admin.from('group_features').delete().eq('group', GROUP).eq('feature', 'drinks').throwOnError();
      await expect(page.getByText('Feature nicht freigeschaltet')).toBeVisible();
    }
  );

  test(
    'a match published for the event shows up in the open games tab',
    { annotation: flow('games.live') },
    async ({ page }) => {
      const ready = liveReady(page, 'event-matches');
      await signIn(page, P.ME.email);
      await page.goto(`/training/event/${EVENT}`);
      await page.getByRole('tab', { name: /^Spiele\s*0$/ }).click();
      await ready;

      await addMatch(EVENT, 21, 13);
      await expect(page.getByRole('tab', { name: /^Spiele\s*1$/ })).toBeVisible();
      await expect(page.getByRole('tabpanel').locator('[data-slot="item"]').first()).toContainText('13');
    }
  );

  test(
    'a score changed by someone else shows up on the open match page',
    { annotation: flow('games.live') },
    async ({ page }) => {
      const matchId = await addMatch(null, 21, 11);
      const ready = liveReady(page, 'match');
      await signIn(page, P.ME.email);
      await page.goto(`/matches/${matchId}`);
      await ready;
      await expect(page.getByText('11', { exact: true }).first()).toBeVisible();

      await admin.schema('games').from('sets').update({ team_b_score: 17 }).eq('match', matchId).throwOnError();
      await expect(page.getByText('17', { exact: true }).first()).toBeVisible();
    }
  );

  test.afterAll(async () => {
    try {
      if (matchIds.length) {
        await admin.schema('games').from('sets').delete().in('match', matchIds);
        await admin.schema('games').from('match').delete().in('id', matchIds);
      }
      await admin.from('events').delete().eq('id', EVENT);
      await admin.from('group_user_mapping').delete().eq('group', GROUP);
      await admin.from('group_features').delete().eq('group', GROUP);
      await admin.from('event_group').delete().eq('id', GROUP);
      for (const id of Object.values(ids)) {
        await admin.from('user_direct_grants').delete().eq('user', id);
        await admin.auth.admin.deleteUser(id);
      }
    } catch {
      /* best effort */
    }
  });
});
