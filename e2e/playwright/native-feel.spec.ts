import { randomUUID } from 'node:crypto';
import { SupabaseClient } from '@supabase/supabase-js';
import { test, expect, flow } from './fixtures';
import { adminClient, ensureUser, grantGroup, logPageOnFailure, signIn } from './helpers';

// Things that make the app behave like a native one on phones: Android's back button and scroll memory.
const stamp = Date.now();
const GROUP = randomUUID();
const ME = { email: `e2e_native_me_${stamp}@test.com`, name: `E2E Native ${stamp}` };
const TITLE = (i: number) => `E2E Native Training ${stamp} #${String(i).padStart(2, '0')}`;

let admin: SupabaseClient;
let userId: string;

test.describe.configure({ mode: 'serial' });

test.describe('Native app feel', () => {
  test.beforeAll(async () => {
    admin = adminClient();
    userId = await ensureUser(admin, ME.email, ME.name);
    await admin
      .from('event_group')
      .upsert({ id: GROUP, name: `E2E Native Gruppe ${stamp}`, access: 'hidden' })
      .throwOnError();
    await grantGroup(admin, GROUP, { feats: ['events'], perms: ['event.signup'] });
    await admin.from('group_user_mapping').upsert({ user: userId, group: GROUP, role: 'user' }).throwOnError();
    // Enough events that the list scrolls on a phone.
    await admin
      .from('events')
      .insert(
        Array.from({ length: 25 }, (_, i) => {
          const start = Date.now() + (i + 1) * 864e5;
          return {
            title: TITLE(i),
            description: '—',
            group: GROUP,
            startingDateTime: new Date(start).toISOString(),
            endDateTime: new Date(start + 36e5).toISOString(),
          };
        })
      )
      .throwOnError();
  });

  test.afterEach(async ({ page }, testInfo) => logPageOnFailure(page, testInfo));

  test(
    'the back button closes the open menu instead of leaving the page @mobile',
    { annotation: flow('misc.back.dialog') },
    async ({ page }, testInfo) => {
      test.skip(testInfo.project.name !== 'mobile', 'phone layout only');
      // Chromium's CloseWatcher is what Android's back button triggers; this stand-in lets the test press it.
      await page.addInitScript(() => {
        const watchers: { onclose: (() => void) | null; alive: boolean }[] = [];
        Object.assign(window, {
          CloseWatcher: class {
            onclose: (() => void) | null = null;
            alive = true;
            constructor() {
              watchers.push(this);
            }
            destroy() {
              this.alive = false;
            }
          },
          pressAndroidBack: () =>
            watchers
              .filter((w) => w.alive)
              .at(-1)
              ?.onclose?.(),
        });
      });
      await signIn(page, ME.email);
      await page.goto('/home');
      await page.getByRole('navigation', { name: 'Hauptnavigation' }).getByRole('button', { name: 'Mehr' }).click();
      const menu = page.getByRole('dialog');
      await expect(menu).toBeVisible();

      await page.evaluate(() => (window as unknown as { pressAndroidBack: () => void }).pressAndroidBack());

      await expect(menu).toBeHidden();
      await expect(page).toHaveURL(/\/home/);
    }
  );

  test(
    'going back to the event list lands where it was left @mobile',
    { annotation: flow('misc.scroll.back') },
    async ({ page }, testInfo) => {
      test.skip(testInfo.project.name !== 'mobile', 'phone layout only');
      await signIn(page, ME.email);
      await page.goto('/training/list');
      const target = page.getByText(TITLE(15), { exact: true });
      await target.scrollIntoViewIfNeeded();
      const left = await page.evaluate(() => document.getElementById('page-scroll')!.scrollTop);
      expect(left).toBeGreaterThan(300);

      await target.click();
      await expect(page).toHaveURL(/\/training\/event\//);
      await expect.poll(() => page.evaluate(() => document.getElementById('page-scroll')!.scrollTop)).toBe(0);

      await page.goBack();
      await expect(page).toHaveURL(/\/training\/list/);
      await expect.poll(() => page.evaluate(() => document.getElementById('page-scroll')!.scrollTop)).toBe(left);
    }
  );

  test.afterAll(async () => {
    try {
      await admin.from('events').delete().eq('group', GROUP);
      await admin.from('group_user_mapping').delete().eq('group', GROUP);
      await admin.from('group_features').delete().eq('group', GROUP);
      await admin.from('group_permissions').delete().eq('group', GROUP);
      await admin.from('event_group').delete().eq('id', GROUP);
      await admin.auth.admin.deleteUser(userId);
    } catch {
      // best-effort
    }
  });
});
