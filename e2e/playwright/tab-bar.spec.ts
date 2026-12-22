import { SupabaseClient } from '@supabase/supabase-js';
import { test, expect, flow } from './fixtures';
import { adminClient, ensureUser, grantUser, logPageOnFailure, signIn } from './helpers';

// Konto → Tab-Leiste: the user picks the three middle tabs of the phone tab bar.
const stamp = Date.now();
const EMAIL = `e2e_tabbar_${stamp}@test.com`;

let admin: SupabaseClient;

test.describe('Tab-Leiste', () => {
  test.beforeAll(async () => {
    admin = adminClient();
    const userId = await ensureUser(admin, EMAIL, `E2E Tab-Leiste ${stamp}`);
    await grantUser(admin, userId, { feats: ['events', 'games'] });
  });

  test.afterEach(async ({ page }, testInfo) => logPageOnFailure(page, testInfo));

  test(
    'a user puts another page into the tab bar and resets it @mobile',
    { annotation: flow('profile.tabBar') },
    async ({ page }, testInfo) => {
      test.skip(testInfo.project.name !== 'mobile', 'phone layout only');
      await signIn(page, EMAIL);
      await page.goto('/user');
      const tabs = page.getByRole('navigation', { name: 'Hauptnavigation' });
      await expect(tabs.getByRole('link', { name: 'Mitteilungen' })).toBeVisible();

      await page
        .getByRole('main')
        .getByRole('link', { name: /Tab-Leiste/ })
        .click();
      await page
        .getByRole('main')
        .getByRole('button', { name: /Platz 2/ })
        .click();
      await page.getByRole('dialog').getByRole('button', { name: 'Spiele', exact: true }).click();

      // The bar changes at once; the page that left it is now in "Mehr".
      await expect(tabs.getByRole('link', { name: 'Spiele' })).toBeVisible();
      await expect(tabs.getByRole('link', { name: 'Mitteilungen' })).toHaveCount(0);
      await tabs.getByRole('button', { name: 'Mehr' }).click();
      await expect(page.getByRole('dialog').getByRole('button', { name: 'Benachrichtigungen' })).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(page.getByRole('dialog')).toBeHidden();

      // Saved on the account, so it survives a reload.
      await page.reload();
      await expect(tabs.getByRole('link', { name: 'Spiele' })).toBeVisible();

      await page.getByRole('button', { name: 'Standard wiederherstellen' }).click();
      await expect(tabs.getByRole('link', { name: 'Mitteilungen' })).toBeVisible();
      await expect(tabs.getByRole('link', { name: 'Spiele' })).toHaveCount(0);
    }
  );
});
