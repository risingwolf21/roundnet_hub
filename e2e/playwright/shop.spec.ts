import { randomUUID } from 'node:crypto';
import { SupabaseClient } from '@supabase/supabase-js';
import { test, expect, flow } from './fixtures';
import { adminClient, ensureUser, grantGroup, logPageOnFailure, signIn } from './helpers';

// Shop, stock items: a group admin creates an item with sizes and stock, a member orders it (stock is
// reserved), the admin ticks paid and handed out, and a member cancels an open order (stock returns).
// Then an item with its own price per cut and a paid initials field is created and ordered.
const stamp = Date.now();
const GROUP = randomUUID();
const ITEM = `E2E Hoodie ${stamp}`;
const PRICED = `E2E Trikot ${stamp}`;
const adminEmail = `e2e_shop_admin_${stamp}@test.com`;
const memberEmail = `e2e_shop_member_${stamp}@test.com`;
const memberName = `Shopper ${stamp}`;

let admin: SupabaseClient;
let memberId = '';

const stockOf = async (value1: string) => {
  const { data } = await admin
    .from('shop_item_variants')
    .select('stock, item:shop_items!inner(name)')
    .eq('shop_items.name', ITEM)
    .eq('value1', value1)
    .maybeSingle();
  return (data as { stock?: number } | null)?.stock ?? null;
};

test.describe.configure({ mode: 'serial' });

test.describe('Shop', () => {
  test.beforeAll(async () => {
    admin = adminClient();
    await admin
      .from('event_group')
      .insert({ id: GROUP, name: `Shop Gruppe ${stamp}`, access: 'hidden' })
      .throwOnError();
    await grantGroup(admin, GROUP, { feats: ['shop'] });
    const adminId = await ensureUser(admin, adminEmail, 'Kassenwart');
    memberId = await ensureUser(admin, memberEmail, memberName);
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
    'a group admin adds a stock item with sizes and stock',
    { annotation: flow('shop.item.create') },
    async ({ page }) => {
      await signIn(page, adminEmail);
      await page.goto('/shop/manage');
      await page.getByRole('radio', { name: /Artikel/ }).click();
      await page.getByRole('banner').getByRole('button', { name: 'Artikel anlegen' }).click();

      const dialog = page.getByRole('dialog');
      await dialog.getByLabel('Name').fill(ITEM);
      await dialog.getByLabel('Preis').fill('45,00');
      await dialog.locator('label[for="shop-item-variants"]').click();
      await dialog.getByLabel('Werte').fill('M, L');
      await dialog.getByLabel('Bestand M').fill('2');
      await dialog.getByRole('button', { name: 'Artikel anlegen' }).click();

      await expect(page.getByText('Artikel angelegt')).toBeVisible();
      await expect(page.getByText(ITEM)).toBeVisible();
      await expect.poll(() => stockOf('M')).toBe(2);
      await expect.poll(() => stockOf('L')).toBe(0);
    }
  );

  test('a member orders a size and the piece is reserved', { annotation: flow('shop.order') }, async ({ page }) => {
    await signIn(page, memberEmail);
    await page.goto('/shop');
    await page.getByRole('button', { name: new RegExp(ITEM) }).click();

    await expect(page.getByRole('radio', { name: 'L' })).toBeDisabled();
    await page.getByRole('radio', { name: 'M' }).click();
    await page.getByRole('button', { name: /Bestellen · 45,00/ }).click();

    await expect(page.getByText('Bestellt. Der Artikel ist für dich reserviert.')).toBeVisible();
    await expect(page.getByText(`1× ${ITEM}`)).toBeVisible();
    await expect.poll(() => stockOf('M')).toBe(1);
  });

  test(
    'the admin ticks paid and handed out, so the order is done',
    { annotation: flow('shop.order.status') },
    async ({ page }) => {
      await signIn(page, adminEmail);
      await page.goto('/shop/manage');
      await page.getByText(memberName).click();

      await page.getByRole('button', { name: 'Als bezahlt markieren' }).click();
      await expect(page.getByRole('button', { name: 'Bezahlt zurücknehmen' })).toBeVisible();
      await page.getByRole('button', { name: 'Als ausgegeben markieren' }).click();
      await expect(page.getByRole('button', { name: 'Ausgegeben zurücknehmen' })).toBeVisible();

      const { data } = await admin.from('shop_orders').select('paid_at, handed_out_at').eq('user', memberId).single();
      expect(data?.paid_at).toBeTruthy();
      expect(data?.handed_out_at).toBeTruthy();
    }
  );

  test(
    'a member cancels an open order and the piece goes back into stock',
    { annotation: flow('shop.order.cancel') },
    async ({ page }) => {
      await signIn(page, memberEmail);
      await page.goto('/shop');
      await page.getByRole('button', { name: new RegExp(ITEM) }).click();
      await page.getByRole('radio', { name: 'M' }).click();
      await page.getByRole('button', { name: /Bestellen · 45,00/ }).click();
      await expect.poll(() => stockOf('M')).toBe(0);

      await page.getByRole('button', { name: 'Bestellung stornieren' }).click();
      await page.getByRole('dialog').getByRole('button', { name: 'Bestellung stornieren' }).click();

      await expect(page.getByText('Bestellung storniert')).toBeVisible();
      await expect.poll(() => stockOf('M')).toBe(1);
    }
  );

  test(
    'a group admin adds an item with an own price per cut and a paid initials field',
    { annotation: flow('shop.item.prices') },
    async ({ page }) => {
      await signIn(page, adminEmail);
      await page.goto('/shop/manage');
      await page.getByRole('radio', { name: /Artikel/ }).click();
      await page.getByRole('banner').getByRole('button', { name: 'Artikel anlegen' }).click();

      const dialog = page.getByRole('dialog');
      await dialog.getByLabel('Name').fill(PRICED);
      await dialog.getByLabel('Preis').fill('35,00');
      await dialog.locator('label[for="shop-item-variants"]').click();
      await dialog.getByLabel('Werte').fill('Trikot, Longsleve');
      await dialog.locator('label[for="shop-item-variant-prices"]').click();
      await dialog.getByLabel('Longsleve', { exact: true }).fill('42,00');
      // Fixing a typo in the value keeps its own price.
      await dialog.getByLabel('Werte').fill('Trikot, Longsleeve');
      await expect(dialog.getByLabel('Longsleeve', { exact: true })).toHaveValue('42,00');
      await dialog.getByLabel('Bestand Trikot').fill('3');
      await dialog.getByLabel('Bestand Longsleeve').fill('3');

      await dialog.getByRole('button', { name: 'Feld hinzufügen' }).click();
      await dialog.getByLabel('Bezeichnung').fill('Initialen');
      await dialog.getByRole('radio', { name: 'Kürzel' }).click();
      await dialog.getByLabel('Aufpreis').fill('3,00');
      await dialog.locator('label[for="shop-field-0-required"]').click();
      await dialog.getByRole('button', { name: 'Artikel anlegen' }).click();

      await expect(page.getByText('Artikel angelegt')).toBeVisible();
      const { data } = await admin
        .from('shop_item_variants')
        .select('value1, price_cents, item:shop_items!inner(name)')
        .eq('shop_items.name', PRICED);
      expect(Object.fromEntries((data ?? []).map((v) => [v.value1, v.price_cents]))).toEqual({
        Trikot: null,
        Longsleeve: 4200,
      });
    }
  );

  test(
    'a member orders the dearer cut with initials and pays price plus surcharge',
    { annotation: flow('shop.order.prices') },
    async ({ page }) => {
      await signIn(page, memberEmail);
      await page.goto('/shop');
      const card = page.getByRole('button', { name: new RegExp(PRICED) });
      await expect(card).toContainText('ab 35,00');
      await card.click();

      // The cut at the item's price is preselected.
      await expect(page.getByRole('button', { name: /Bestellen · 35,00/ })).toBeVisible();
      await page.getByRole('radio', { name: 'Longsleeve' }).click();
      await expect(page.getByRole('button', { name: /Bestellen · 42,00/ })).toBeVisible();
      await page.getByLabel(/Initialen/).fill('kw');
      await expect(page.getByLabel(/Initialen/)).toHaveValue('KW');
      await page.getByRole('button', { name: /Bestellen · 45,00/ }).click();

      await expect(page.getByText('Bestellt. Der Artikel ist für dich reserviert.')).toBeVisible();
      await expect
        .poll(async () => {
          const { data } = await admin
            .from('shop_order_lines')
            .select('unit_price_cents, fields')
            .eq('item_name', PRICED)
            .maybeSingle();
          return data && { price: data.unit_price_cents, value: (data.fields as { value: string }[])[0]?.value };
        })
        .toEqual({ price: 4500, value: 'KW' });
    }
  );
});
