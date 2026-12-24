import { randomUUID } from 'node:crypto';
import { Page } from '@playwright/test';
import { test, expect, flow } from './fixtures';
import { adminClient, ensureUser, logPageOnFailure, PASSWORD, signIn } from './helpers';

/** Chromium answers every passkey prompt itself, as if the user had put a finger on the sensor. */
async function simulateFingerprintSensor(page: Page) {
  const devTools = await page.context().newCDPSession(page);
  await devTools.send('WebAuthn.enable');
  await devTools.send('WebAuthn.addVirtualAuthenticator', {
    options: {
      protocol: 'ctap2',
      transport: 'internal',
      hasResidentKey: true,
      hasUserVerification: true,
      isUserVerified: true,
      automaticPresenceSimulation: true,
    },
  });
}

// Auth + password-reset UI flow, selectors aligned to LoginForm / ForgotPassword.
test.describe('Auth', () => {
  const email = `e2e_auth_${Date.now()}@test.com`;
  let userId = '';

  test.beforeAll(async () => {
    userId = await ensureUser(adminClient(), email, 'Auth E2E');
  });

  test.afterEach(async ({ page }, testInfo) => logPageOnFailure(page, testInfo));

  test('a confirmed user can log in and reach the app', { annotation: flow('auth.login') }, async ({ page }) => {
    await page.goto('/auth/login');
    await page.fill('#email', email);
    await page.fill('#password', PASSWORD);
    await page.click('button:has-text("Login")');

    // LoginForm only persists the session (no explicit redirect); once it exists, a protected
    // route must not bounce back to the login page.
    await page.waitForFunction(
      () => Object.keys(window.localStorage).some((k) => k.includes('auth-token')),
      undefined,
      { timeout: 30_000 }
    );
    await page.goto('/');
    await expect(page).not.toHaveURL(/\/auth\/login/);
  });

  test(
    'a wrong password keeps the user on the login page with an error',
    { annotation: flow('auth.login.wrong') },
    async ({ page }) => {
      await page.goto('/auth/login');
      await page.fill('#email', email);
      await page.fill('#password', 'definitely-the-wrong-password');
      await page.click('button:has-text("Login")');

      await expect(page.getByText('Login fehlgeschlagen. Versuche es erneut!')).toBeVisible();
      await expect(page).toHaveURL(/\/auth\/login/);
    }
  );

  test(
    'a user adds a passkey, logs in with it and removes it @mobile',
    { annotation: flow('auth.passkey') },
    async ({ page }) => {
      await simulateFingerprintSensor(page);
      const passkeyEmail = `e2e_passkey_${randomUUID()}@test.com`;
      await ensureUser(adminClient(), passkeyEmail, 'Passkey E2E');
      const logOut = async () => {
        await page.goto('/user');
        await page.getByRole('button', { name: 'Logout' }).click();
        await expect(page).toHaveURL(/auth\/login/);
      };
      const passkeys = page.getByRole('main').getByRole('listitem');

      await signIn(page, passkeyEmail);
      await page.goto('/user');
      await page.getByRole('main').getByRole('link', { name: 'Passkeys' }).click();
      await page.getByRole('button', { name: 'Passkey hinzufügen' }).click();
      await expect(page.getByText('Passkey hinzugefügt')).toBeVisible();
      await expect(passkeys).toHaveCount(1);
      await expect(passkeys).toContainText('noch nicht genutzt');

      await logOut();
      await page.getByRole('button', { name: 'Mit Passkey einloggen' }).click();
      await expect(page).not.toHaveURL(/\/auth\/login/);

      await page.goto('/user/passkeys');
      await expect(passkeys).toContainText('zuletzt genutzt am');
      await passkeys.getByRole('button', { name: /entfernen/ }).click();
      await page.getByRole('dialog').getByRole('button', { name: 'Entfernen' }).click();
      await expect(page.getByText('Passkey entfernt')).toBeVisible();
      await expect(passkeys).toHaveCount(0);

      // The device still offers the removed passkey, but it no longer opens the account.
      await logOut();
      await page.getByRole('button', { name: 'Mit Passkey einloggen' }).click();
      await expect(page.getByRole('alert')).toContainText('Dieser Passkey funktioniert nicht mehr.');
      await expect(page).toHaveURL(/\/auth\/login/);
    }
  );

  test(
    'forgot-password is reachable from login and confirms the request',
    { annotation: flow('auth.forgot') },
    async ({ page }) => {
      await page.goto('/auth/login');
      await page.getByText('Passwort vergessen?').click();
      await expect(page).toHaveURL(/\/auth\/forgot-password/);

      await page.fill('#email', email);
      await page.getByRole('button', { name: 'Abschicken' }).click();

      // On success the form is replaced by a confirmation card (mail goes to the local Inbucket).
      await expect(page.getByText('Email wurde versendet')).toBeVisible();
    }
  );

  test.afterAll(async () => {
    if (userId)
      await adminClient()
        .auth.admin.deleteUser(userId)
        .catch(() => undefined);
  });
});
