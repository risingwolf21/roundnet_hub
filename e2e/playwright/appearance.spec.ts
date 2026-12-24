import { randomUUID } from 'node:crypto';
import { expect, flow, test } from './fixtures';
import { adminClient, ensureUser, logPageOnFailure, signIn } from './helpers';

// Konto → Darstellung: the app follows the device's light/dark setting until the user picks one.
// The choice is saved on the device.
const EMAIL = `e2e_appearance_${randomUUID()}@test.com`;
const admin = adminClient();
let userId = '';

test.beforeAll(async () => {
  userId = await ensureUser(admin, EMAIL, 'E2E Darstellung');
});

test.afterEach(async ({ page }, testInfo) => logPageOnFailure(page, testInfo));

test.afterAll(async () => {
  await admin.auth.admin.deleteUser(userId).catch(() => undefined);
});

test(
  'dark mode follows the device until the user picks light or dark @mobile',
  { annotation: flow('profile.appearance') },
  async ({ page }) => {
    const html = page.locator('html');
    const statusBar = page.locator('meta[name="theme-color"]');

    await page.emulateMedia({ colorScheme: 'dark' });
    await signIn(page, EMAIL);
    await expect(html).toHaveClass(/dark/);
    await expect(statusBar).toHaveAttribute('content', '#0f0f0f');

    await page.goto('/user');
    await page.getByRole('main').getByRole('link', { name: 'Darstellung Automatisch' }).click();
    await page.getByRole('radio', { name: 'Hell' }).click();
    await expect(html).not.toHaveClass(/dark/);
    await expect(statusBar).toHaveAttribute('content', '#ffffff');

    // Still light after a restart, although the device is dark.
    await page.reload();
    await expect(page.getByRole('radio', { name: 'Hell' })).toBeChecked();
    await expect(html).not.toHaveClass(/dark/);

    await page.emulateMedia({ colorScheme: 'light' });
    await page.getByRole('radio', { name: 'Dunkel' }).click();
    await expect(html).toHaveClass(/dark/);

    await page.getByRole('radio', { name: 'Automatisch' }).click();
    await expect(html).not.toHaveClass(/dark/);
  }
);
