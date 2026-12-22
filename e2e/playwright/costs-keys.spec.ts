import { SupabaseClient } from '@supabase/supabase-js';
import { test, expect, flow } from './fixtures';
import { adminClient, ensureUser, grantUser, logPageOnFailure, signIn } from './helpers';

// Tournament costs (personal cost tracker) and the key holder list (who has which key).
const stamp = Date.now();
const TOURNAMENT = `E2E Cup ${stamp}`;
const KEY = `E2E Hallenschlüssel ${stamp}`;
const PLAYER = { email: `e2e_ck_player_${stamp}@test.com`, name: `E2E Reisende ${stamp}` };
const HOLDER = { email: `e2e_ck_holder_${stamp}@test.com`, name: `E2E Schlüsselträger ${stamp}` };
const NEXT = { email: `e2e_ck_next_${stamp}@test.com`, name: `E2E Nachfolgerin ${stamp}` };
const NEW_ITEM = `E2E Ballsack ${stamp}`;
const MANAGER = { email: `e2e_ck_mgr_${stamp}@test.com`, name: `E2E Schlüsselwart ${stamp}` };

let admin: SupabaseClient;
const ids: Record<string, string> = {};
let keyId = 0;

const costs = async () => {
  const { data } = await admin
    .from('tournament_costs')
    .select('id, amount, category')
    .eq('user_id', ids.PLAYER)
    .eq('tournament', TOURNAMENT);
  return (data ?? []) as { id: string; amount: number; category: string }[];
};
const holderOfKey = async () => {
  const { data } = await admin.from('items').select('current_holder').eq('id', keyId).single();
  return (data as { current_holder: string | null }).current_holder;
};

test.describe.configure({ mode: 'serial' });

test.describe('Turnierkosten & Schlüssel', () => {
  test.beforeAll(async () => {
    admin = adminClient();
    for (const [k, u] of Object.entries({ PLAYER, HOLDER, NEXT, MANAGER }))
      ids[k] = await ensureUser(admin, u.email, u.name);
    await grantUser(admin, ids.PLAYER, { feats: ['costs'] });
    for (const k of ['HOLDER', 'NEXT']) await grantUser(admin, ids[k], { perms: ['items.update.holder'] });
    await grantUser(admin, ids.MANAGER, { perms: ['items.manage'] });
    // Items have no group: everyone signed in sees them, items.update.holder records handovers (key_handover RPC).
    const { data } = await admin
      .from('items')
      .insert({ name: KEY, current_holder: ids.HOLDER })
      .select('id')
      .single()
      .throwOnError();
    keyId = (data as { id: number }).id;
  });

  test.afterEach(async ({ page }, testInfo) => logPageOnFailure(page, testInfo));

  test(
    'a player records a tournament cost @mobile',
    { annotation: flow('costs.add', 'costs.view') },
    async ({ page }, testInfo) => {
      test.skip(testInfo.project.name === 'mobile' && (await costs()).length > 0, 'desktop already recorded it');
      await signIn(page, PLAYER.email);
      await page.goto('/costs');
      await page.locator('button:has(svg.lucide-plus)').first().click();
      await page.getByPlaceholder('Turniername').fill(TOURNAMENT);
      await page.getByPlaceholder('0.00').fill('42.5');
      await page.getByRole('dialog').getByRole('button', { name: 'Speichern' }).click();

      await expect.poll(async () => (await costs()).map((c) => Number(c.amount))).toEqual([42.5]);
      await expect(page.getByText(TOURNAMENT).first()).toBeVisible();
      await expect(page.getByText(/42,50\s*€|42\.50\s*€/).first()).toBeVisible();
    }
  );

  test('a player edits and deletes the cost entry', { annotation: flow('costs.edit') }, async ({ page }) => {
    await signIn(page, PLAYER.email);
    await page.goto('/costs');
    await page
      .locator('[data-slot="item"]', { hasText: /42[,.]50/ })
      .first()
      .click();
    await page.getByPlaceholder('0.00').fill('50');
    await page.getByRole('dialog').getByRole('button', { name: 'Speichern' }).click();
    await expect.poll(async () => (await costs()).map((c) => Number(c.amount))).toEqual([50]);

    await page
      .locator('[data-slot="item"]', { hasText: /50[,.]00/ })
      .first()
      .click();
    await page.getByRole('dialog').getByRole('button', { name: 'Löschen' }).click();
    await page.getByRole('button', { name: 'Bestätigen' }).click();
    await expect.poll(async () => (await costs()).length).toBe(0);
  });

  test('the key list shows who holds which key', { annotation: flow('keys.list') }, async ({ page }) => {
    await signIn(page, NEXT.email);
    await page.goto('/keys');
    const row = page.locator('[data-slot="item"]', { has: page.getByText(KEY, { exact: true }) });
    await expect(row).toContainText(HOLDER.name);
  });

  test('the holder hands the key over to someone else', { annotation: flow('keys.handover') }, async ({ page }) => {
    await signIn(page, HOLDER.email);
    await page.goto('/keys');
    const row = page.locator('[data-slot="item"]', { has: page.getByText(KEY, { exact: true }) });
    await row.getByRole('button', { name: 'Abgeben' }).click();
    await page.getByText(NEXT.name, { exact: true }).click();
    await page.getByRole('button', { name: 'Bestätigen' }).click();
    await expect.poll(holderOfKey).toBe(ids.NEXT);
    await expect(row).toContainText(NEXT.name);
  });

  test(
    'a key manager creates an item that someone else holds right away',
    { annotation: flow('keys.add') },
    async ({ page }) => {
      await signIn(page, MANAGER.email);
      await page.goto('/keys');
      await page.getByRole('button', { name: 'Gegenstand erstellen' }).click();
      const sheet = page.getByRole('dialog');
      await sheet.locator('#item-name').fill(NEW_ITEM);
      // The holder starts as the creator; pick someone else instead.
      await expect(sheet.locator('#item-holder')).toContainText('Du');
      await sheet.locator('#item-holder').click();
      const picker = page.getByRole('dialog', { name: 'Spieler auswählen' });
      await picker.getByPlaceholder('Name suchen').fill(NEXT.name);
      await picker.getByText(NEXT.name, { exact: true }).click();
      await expect(sheet.locator('#item-holder')).toContainText(NEXT.name);
      await sheet.getByRole('button', { name: 'Speichern' }).click();
      await expect
        .poll(
          async () =>
            (await admin.from('items').select('current_holder').eq('name', NEW_ITEM).maybeSingle()).data?.current_holder
        )
        .toBe(ids.NEXT);
      // Creating with a holder counts as the first handover in the history.
      const { data: item } = await admin.from('items').select('id').eq('name', NEW_ITEM).single();
      const { data: history } = await admin
        .from('item_history')
        .select('past_user, current_user')
        .eq('key', (item as { id: number }).id);
      expect(history).toEqual([{ past_user: null, current_user: ids.NEXT }]);
    }
  );

  test('a key manager renames a key', { annotation: flow('keys.add') }, async ({ page }) => {
    await signIn(page, MANAGER.email);
    await page.goto('/keys');
    // Key managers open the editor by tapping the key's row.
    await page.getByText(KEY, { exact: true }).click();
    const renamed = `${KEY} neu`;
    await page.getByRole('dialog').locator('#item-name').first().fill(renamed);
    await page.getByRole('dialog').getByRole('button', { name: 'Speichern' }).click();
    await expect
      .poll(async () => (await admin.from('items').select('name').eq('id', keyId).single()).data?.name)
      .toBe(renamed);
  });

  test(
    'a key manager picks an icon for an item and the list shows it',
    { annotation: flow('keys.icon') },
    async ({ page }) => {
      await signIn(page, MANAGER.email);
      await page.goto('/keys');
      // An earlier test renamed the key to "<KEY> neu", so match it loosely.
      await page.getByText(KEY).first().click();
      const dialog = page.getByRole('dialog');
      await dialog.getByRole('radio', { name: 'Ball' }).click();
      await expect(dialog.getByRole('radio', { name: 'Ball' })).toHaveAttribute('aria-checked', 'true');
      await dialog.getByRole('button', { name: 'Speichern' }).click();
      await expect
        .poll(async () => (await admin.from('items').select('icon').eq('id', keyId).single()).data?.icon)
        .toBe('ball');
      await expect(page.getByRole('dialog')).toHaveCount(0);
      const row = page.locator('[data-slot="item"]', { hasText: KEY }).first();
      await expect(row.locator('svg.lucide-volleyball')).toBeVisible();
    }
  );

  test('without items.manage there is no key administration', { annotation: flow('keys.add') }, async ({ page }) => {
    await signIn(page, HOLDER.email);
    await page.goto('/keys');
    await expect(page.getByText(KEY, { exact: false }).first()).toBeVisible();
    await expect(page.locator('button:has(svg.lucide-plus)')).toHaveCount(0);
    await page.getByText(KEY).first().click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
  });

  test(
    'the info text above the list comes from app_config and hides when empty',
    { annotation: flow('keys.info') },
    async ({ page }) => {
      const INFO = `E2E Hinweis ${stamp}`;
      const { data: before } = await admin
        .from('app_config')
        .select('value')
        .eq('key', 'items_info_text')
        .maybeSingle();
      try {
        await admin.from('app_config').upsert({ key: 'items_info_text', value: INFO }).throwOnError();
        await signIn(page, HOLDER.email);
        await page.goto('/keys');
        await expect(page.getByText(INFO, { exact: true })).toBeVisible();

        await admin.from('app_config').upsert({ key: 'items_info_text', value: '' }).throwOnError();
        await page.reload();
        // An earlier test renamed the key to "<KEY> neu", so match it loosely.
        await expect(page.getByText(KEY).first()).toBeVisible();
        await expect(page.locator('main').getByRole('alert')).toHaveCount(0);
      } finally {
        if (before) await admin.from('app_config').upsert({ key: 'items_info_text', value: before.value });
        else await admin.from('app_config').delete().eq('key', 'items_info_text');
      }
    }
  );

  test.afterAll(async () => {
    try {
      await admin.from('tournament_costs').delete().eq('user_id', ids.PLAYER);
      await admin.from('item_history').delete().eq('item', keyId);
      await admin.from('items').delete().eq('id', keyId);
      const { data: created } = await admin.from('items').select('id').eq('name', NEW_ITEM).maybeSingle();
      if (created) {
        await admin.from('item_history').delete().eq('key', created.id);
        await admin.from('items').delete().eq('id', created.id);
      }
      for (const id of Object.values(ids)) {
        await admin.from('user_direct_grants').delete().eq('user', id);
        await admin.auth.admin.deleteUser(id);
      }
    } catch {
      // best-effort
    }
  });
});
