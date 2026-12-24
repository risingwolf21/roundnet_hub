import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { SupabaseClient } from '@supabase/supabase-js';
import { test, expect, flow } from './fixtures';
import { adminClient, ensureUser, grantGroup, logPageOnFailure, signIn } from './helpers';

// Shop, group orders: a group admin sets up a round with a jersey that asks for a name per piece and
// opens it, a member fills the cart and sends the order, the admin closes the round and downloads the
// supplier CSV.
const stamp = Date.now();
const GROUP = randomUUID();
const ROUND = `E2E Trikots ${stamp}`;
const ITEM = `E2E Trikot ${stamp}`;
const adminEmail = `e2e_round_admin_${stamp}@test.com`;
const memberEmail = `e2e_round_member_${stamp}@test.com`;
const memberName = `Rundenkäufer ${stamp}`;

let admin: SupabaseClient;

const roundRow = async () => {
  const { data } = await admin.from('shop_rounds').select('id, opened_at, closed_at').eq('name', ROUND).maybeSingle();
  return data as { id: string; opened_at: string | null; closed_at: string | null } | null;
};

test.describe.configure({ mode: 'serial' });

test.describe('Shop group orders', () => {
  test.beforeAll(async () => {
    admin = adminClient();
    await admin
      .from('event_group')
      .insert({ id: GROUP, name: `Runden Gruppe ${stamp}`, access: 'hidden' })
      .throwOnError();
    await grantGroup(admin, GROUP, { feats: ['shop'] });
    const adminId = await ensureUser(admin, adminEmail, 'Trikotwart');
    const memberId = await ensureUser(admin, memberEmail, memberName);
    await admin
      .from('group_user_mapping')
      .insert([
        { user: adminId, group: GROUP, role: 'admin' },
        { user: memberId, group: GROUP, role: 'user' },
      ])
      .throwOnError();
  });

  test.afterEach(async ({ page }, testInfo) => logPageOnFailure(page, testInfo));

  test(
    'a group admin creates a round with a custom field and opens it',
    { annotation: flow('shop.round.create') },
    async ({ page }) => {
      await signIn(page, adminEmail);
      await page.goto('/shop/manage');
      await page.getByRole('button', { name: 'Neue Sammelbestellung' }).click();

      let dialog = page.getByRole('dialog');
      await dialog.getByLabel('Name').fill(ROUND);
      await dialog.getByRole('button', { name: 'Anlegen' }).click();
      await expect(page.getByText('Sammelbestellung angelegt')).toBeVisible();

      await page.getByRole('button', { name: 'Artikel anlegen' }).click();
      dialog = page.getByRole('dialog');
      await dialog.getByLabel('Name').fill(ITEM);
      await dialog.getByLabel('Preis').fill('50,00');
      await dialog.locator('label[for="shop-item-variants"]').click();
      await dialog.getByLabel('Werte').fill('S, M');
      await dialog.getByRole('button', { name: 'Feld hinzufügen' }).click();
      await dialog.getByLabel('Bezeichnung').fill('Flock');
      await dialog.getByRole('button', { name: 'Artikel anlegen' }).click();
      await expect(page.getByText('Artikel angelegt')).toBeVisible();

      await page.getByRole('button', { name: 'Sammelbestellung öffnen' }).click();
      await page.getByRole('dialog').getByRole('button', { name: 'Sammelbestellung öffnen' }).click();
      await expect(page.getByText('Sammelbestellung geöffnet')).toBeVisible();
      await expect.poll(async () => !!(await roundRow())?.opened_at).toBe(true);
    }
  );

  test(
    'a member puts the jersey with a name in the cart and sends the order',
    { annotation: flow('shop.round.order') },
    async ({ page }) => {
      await signIn(page, memberEmail);
      await page.goto('/shop');
      await page.getByText(ROUND).click();
      await page.getByRole('button', { name: `${ITEM} hinzufügen` }).click();

      const dialog = page.getByRole('dialog');
      await dialog.getByRole('radio', { name: 'M' }).click();
      await dialog.getByRole('button', { name: /In den Warenkorb · 50,00/ }).click();
      await expect(dialog.getByText('Bitte ausfüllen.')).toBeVisible();
      await dialog.getByLabel('Flock').fill('KARL');
      await dialog.getByRole('button', { name: /In den Warenkorb · 50,00/ }).click();

      await expect(page.getByText(`1× ${ITEM}`)).toBeVisible();
      await page.getByRole('button', { name: /Bestellung abschicken · 50,00/ }).click();
      await expect(page.getByText('Bestellung abgeschickt')).toBeVisible();

      const { data } = await admin
        .from('shop_order_lines')
        .select('fields, variant_label')
        .eq('item_name', ITEM)
        .single();
      expect(data?.variant_label).toBe('M');
      expect(data?.fields).toEqual([expect.objectContaining({ label: 'Flock', value: 'KARL' })]);
    }
  );

  test(
    'the admin closes the round and downloads the supplier list',
    { annotation: flow('shop.round.csv') },
    async ({ page }) => {
      const round = await roundRow();
      await signIn(page, adminEmail);
      await page.goto(`/shop/manage/rounds/${round!.id}`);

      await page.getByRole('button', { name: 'Jetzt schließen' }).click();
      await page.getByRole('dialog').getByRole('button', { name: 'Jetzt schließen' }).click();
      await expect(page.getByText('Sammelbestellung geschlossen')).toBeVisible();

      const download = page.waitForEvent('download');
      await page.getByRole('button', { name: 'Liste für Lieferanten (CSV)' }).click();
      const csv = await readFile((await (await download).path())!, 'utf8');
      expect(csv.replace(/^\uFEFF/, '').split('\r\n')).toEqual([
        'Artikel;Größe;Flock;Besteller',
        `${ITEM};M;KARL;${memberName}`,
        '',
      ]);
    }
  );
});
