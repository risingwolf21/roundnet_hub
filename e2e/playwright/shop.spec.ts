import { randomUUID } from 'node:crypto';
import { SupabaseClient } from '@supabase/supabase-js';
import { test, expect, flow } from './fixtures';
import { adminClient, ensureUser, grantGroup, logPageOnFailure, signIn } from './helpers';

// Shop, stock items: a group admin creates an item with sizes and stock, a member orders it (stock is
// reserved), the admin ticks paid and handed out, and a member cancels an open order (stock returns).
const stamp = Date.now();
const GROUP = randomUUID();
const ITEM = `E2E Hoodie ${stamp}`;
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
    await admin.from('event_group').insert({ id: GROUP, name: `Shop Gruppe ${stamp}`, visible: true, is_public: false }).throwOnError();
    await grantGroup(admin, GROUP, { feats: ['shop'] });
    const adminId = await ensureUser(admin, adminEmail, 'Kassenwart');
    memberId = await ensureUser(admin, memberEmail, memberName);
    await admin.from('group_user_mapping').insert([
      { user: adminId, group: GROUP, role: 'admin' },
      { user: memberId, group: GROUP, role: 'user' },
    ]).throwOnError();
  });

  test.afterEach(async ({ page }, testInfo) => logPageOnFailure(page, testInfo));

  test('a group admin adds a stock item with sizes and stock', { annotation: flow('shop.item.create') }, async ({ page }) => {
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
  });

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

  test('the admin ticks paid and handed out, so the order is done', { annotation: flow('shop.order.status') }, async ({ page }) => {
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
  });

  test('a member cancels an open order and the piece goes back into stock', { annotation: flow('shop.order.cancel') }, async ({ page }) => {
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
  });
});
