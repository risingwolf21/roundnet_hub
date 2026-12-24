import { Page } from '@playwright/test';
import { SupabaseClient } from '@supabase/supabase-js';
import { test, expect, flow } from './fixtures';
import { adminClient, ensureUser, logPageOnFailure, signIn } from './helpers';

// In-app notifications (list, open → read + jump to target, clear all), notification topic
// preferences, and web-push registration up to the browser boundary.
const stamp = Date.now();
const EMAIL = `e2e_notify_${stamp}@test.com`;
const N_LINK = `E2E Gruppe gefunden ${stamp}`;
const N_PLAIN = `E2E Hinweis ${stamp}`;
const N_GROUP = `E2E Challenge ${stamp}`;

let admin: SupabaseClient;
let userId = '';

const notifications = async () => {
  const { data } = await admin
    .schema('notifications')
    .from('notifications')
    .select('id, title, dismissed_at')
    .eq('user', userId);
  return (data ?? []) as { id: string; title: string; dismissed_at: string | null }[];
};

/**
 * The dev server registers no service worker, and a real push subscription would talk to the
 * browser vendor's push service. Stub serviceWorker/PushManager so the app's own code path
 * (permission → subscribe → upsert_webpush_subscription) runs and we can check what it stores.
 */
async function stubPush(page: Page, endpoint: string, startPermission: NotificationPermission = 'granted') {
  await page.context().grantPermissions(['notifications']);
  await page.addInitScript(
    ({ ep, startPermission }) => {
      // Headless Chromium in CI keeps Notification.permission at "denied" despite grantPermissions,
      // so pin the browser-side permission as well (by default: the user has allowed notifications).
      let permission = startPermission;
      try {
        Object.defineProperty(Notification, 'permission', { configurable: true, get: () => permission });
        Notification.requestPermission = async () => (permission = 'granted');
      } catch {
        /* ignore */
      }
      const key = (n: number) => new Uint8Array(Array.from({ length: n }, (_, i) => (i * 7 + 3) % 256)).buffer;
      let current: unknown = null;
      const subscription = {
        endpoint: ep,
        expirationTime: null,
        getKey: (name: string) => (name === 'p256dh' ? key(65) : key(16)),
        unsubscribe: async () => {
          current = null;
          return true;
        },
        toJSON: () => ({ endpoint: ep }),
      };
      const registration = {
        pushManager: {
          getSubscription: async () => current,
          subscribe: async () => (current = subscription),
          permissionState: async () => 'granted',
        },
        showNotification: async () => undefined,
        update: async () => undefined,
      };
      Object.defineProperty(navigator, 'serviceWorker', {
        configurable: true,
        value: {
          ready: Promise.resolve(registration),
          controller: null,
          register: async () => registration,
          getRegistration: async () => registration,
          getRegistrations: async () => [registration],
          addEventListener: () => undefined,
          removeEventListener: () => undefined,
        },
      });
    },
    { ep: endpoint, startPermission }
  );
}

/** How many devices of the user get pushes at this endpoint. */
const activeDevices = async (endpoint: string) => {
  const { count } = await admin
    .schema('notifications')
    .from('web_push_subscriptions')
    .select('id', { count: 'exact', head: true })
    .eq('user', userId)
    .eq('endpoint', endpoint)
    .is('revoked_at', null)
    .throwOnError();
  return count;
};

test.describe.configure({ mode: 'serial' });

test.describe('Mitteilungen', () => {
  test.beforeAll(async () => {
    admin = adminClient();
    userId = await ensureUser(admin, EMAIL, `E2E Benachrichtigt ${stamp}`);
    await admin
      .schema('notifications')
      .from('notifications')
      .insert([
        {
          user: userId,
          title: N_LINK,
          body: 'Tippe, um zur Gruppenliste zu springen',
          topic: 'group.join',
          data: { url: '/groups/list' },
        },
        { user: userId, title: N_PLAIN, body: 'Nur zur Info', topic: 'event.canceled', data: {} },
        ...['Anna', 'Ben', 'Cleo'].map((name) => ({
          user: userId,
          title: N_GROUP,
          body: `${name} hat einen neuen Punkt eingetragen`,
          topic: 'challenge.entry.added',
          data: { url: '/groups/list' },
        })),
      ])
      .throwOnError();
  });

  test.afterEach(async ({ page }, testInfo) => logPageOnFailure(page, testInfo));

  test(
    'the notification list shows the user’s notifications @mobile',
    { annotation: flow('notifications.list') },
    async ({ page }) => {
      await signIn(page, EMAIL);
      await page.goto('/notifications');
      await expect(page.getByText(N_LINK)).toBeVisible();
      await expect(page.getByText(N_PLAIN)).toBeVisible();
    }
  );

  test(
    'opening a notification marks it read and jumps to its target',
    { annotation: flow('notifications.read') },
    async ({ page }) => {
      await signIn(page, EMAIL);
      await page.goto('/notifications');
      await page.getByText(N_LINK).click();
      await expect(page).toHaveURL(/\/groups\/list/);
      await expect
        .poll(async () => (await notifications()).find((n) => n.title === N_LINK)?.dismissed_at)
        .not.toBeNull();
    }
  );

  test(
    'several notifications about the same thing are one entry that unfolds',
    { annotation: flow('notifications.group') },
    async ({ page }) => {
      await signIn(page, EMAIL);
      await page.goto('/notifications');
      const group = page.getByRole('button', { name: new RegExp(N_GROUP) });
      await expect(group).toHaveCount(1);
      await group.click();
      for (const name of ['Anna', 'Ben', 'Cleo']) await expect(page.getByText(`${name} hat einen`)).toBeVisible();

      await page.getByRole('button', { name: 'Öffnen', exact: true }).click();
      await expect(page).toHaveURL(/\/groups\/list/);
      const unreadOfGroup = async () =>
        (await notifications()).filter((n) => n.title === N_GROUP && !n.dismissed_at).length;
      await expect.poll(unreadOfGroup).toBe(0);
    }
  );

  test('clearing removes all notifications', { annotation: flow('notifications.clear') }, async ({ page }) => {
    await signIn(page, EMAIL);
    await page.goto('/notifications');
    await expect(page.getByText(N_PLAIN)).toBeVisible();
    await page.locator('button:has(svg.lucide-trash-2)').click();
    await page.getByRole('button', { name: 'Alle löschen' }).click();
    await expect(page.getByText(N_PLAIN)).toHaveCount(0);
    await expect.poll(async () => (await notifications()).length).toBe(0);
  });

  test(
    'a topic can be switched off in the profile',
    { annotation: flow('profile.notifications') },
    async ({ page }) => {
      await stubPush(page, `https://push.e2e.invalid/topics-${stamp}`);
      await signIn(page, EMAIL);
      await page.goto('/user');
      await page
        .getByRole('main')
        .getByRole('link', { name: /^Mitteilungen/ })
        .click();
      const topic = page.getByRole('switch', { name: 'Event abgesagt' });
      await expect(topic).toHaveAttribute('aria-checked', 'true');
      await topic.click();
      await expect
        .poll(async () => {
          const { data } = await admin
            .schema('notifications')
            .from('user_notification_preferences')
            .select('enabled')
            .eq('user', userId)
            .eq('topic', 'event.canceled');
          return (data ?? []).map((r) => (r as { enabled: boolean }).enabled);
        })
        .toEqual([false]);
    }
  );

  test('enabling push stores the device subscription', { annotation: flow('notifications.push') }, async ({ page }) => {
    const endpoint = `https://push.e2e.invalid/${stamp}`;
    await stubPush(page, endpoint);
    await signIn(page, EMAIL);
    await page.goto('/user');
    await page
      .getByRole('main')
      .getByRole('link', { name: /^Mitteilungen/ })
      .click();
    // Depending on timing the app may already have registered in the background (WebPushKeeper).
    const enable = page
      .getByRole('button', { name: /Benachrichtigungen aktivieren|Gerät registrieren|Neu koppeln/ })
      .first();
    await enable.click();

    await expect.poll(() => activeDevices(endpoint)).toBe(1);
  });

  test(
    'the home page card turns push on after a tap @mobile',
    { annotation: flow('notifications.pushCard') },
    async ({ page }) => {
      const endpoint = `https://push.e2e.invalid/card-${test.info().project.name}-${stamp}`;
      await stubPush(page, endpoint, 'default');
      await signIn(page, EMAIL);
      await page.goto('/home');
      const turnOn = page.getByRole('button', { name: 'Mitteilungen einschalten' });
      await expect(turnOn).toBeVisible();
      expect(await activeDevices(endpoint)).toBe(0);

      await turnOn.click();
      await expect(page.getByText('Mitteilungen sind eingeschaltet')).toBeVisible();
      await expect(turnOn).toHaveCount(0);
      await expect.poll(() => activeDevices(endpoint)).toBe(1);
    }
  );

  test.afterAll(async () => {
    try {
      await admin.schema('notifications').from('notifications').delete().eq('user', userId);
      await admin.schema('notifications').from('user_notification_preferences').delete().eq('user', userId);
      await admin.schema('notifications').from('web_push_subscriptions').delete().eq('user', userId);
      if (userId) await admin.auth.admin.deleteUser(userId);
    } catch {
      // best-effort
    }
  });
});
