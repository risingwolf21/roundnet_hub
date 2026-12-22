import { randomUUID } from 'node:crypto';
import { SupabaseClient } from '@supabase/supabase-js';
import { test, expect, flow } from './fixtures';
import { adminClient, ensureUser, grantGroup, logPageOnFailure, signIn } from './helpers';

// Start page, help page and the phone navigation (tab bar and "Mehr" panel).
const stamp = Date.now();
const GROUP = randomUUID();
const EVENT = randomUUID();
const EVENT_TITLE = `E2E Startseiten-Event ${stamp}`;
const ME = { email: `e2e_gen_me_${stamp}@test.com`, name: `E2E Sucherin ${stamp}` };
const MATE = { email: `e2e_gen_mate_${stamp}@test.com`, name: `E2E Mitspieler ${stamp}` };

let admin: SupabaseClient;
const ids: Record<string, string> = {};

test.describe.configure({ mode: 'serial' });

test.describe('Allgemein', () => {
  test.beforeAll(async () => {
    admin = adminClient();
    for (const [k, u] of Object.entries({ ME, MATE })) ids[k] = await ensureUser(admin, u.email, u.name);
    await admin
      .from('event_group')
      .upsert({ id: GROUP, name: `E2E Allgemein Gruppe ${stamp}`, access: 'hidden' })
      .throwOnError();
    await grantGroup(admin, GROUP, { feats: ['events'], perms: ['event.signup'] });
    await admin
      .from('group_user_mapping')
      .upsert([
        { user: ids.ME, group: GROUP, role: 'user' },
        { user: ids.MATE, group: GROUP, role: 'user' },
      ])
      .throwOnError();
    const start = Date.now() + 864e5;
    await admin
      .from('events')
      .insert({
        id: EVENT,
        title: EVENT_TITLE,
        description: '—',
        group: GROUP,
        startingDateTime: new Date(start).toISOString(),
        endDateTime: new Date(start + 36e5).toISOString(),
      })
      .throwOnError();
  });

  test.afterEach(async ({ page }, testInfo) => logPageOnFailure(page, testInfo));

  test(
    'a member lands on the start page with their upcoming events @mobile',
    { annotation: flow('misc.home') },
    async ({ page }) => {
      await signIn(page, ME.email);
      await page.goto('/');
      await expect(page).toHaveURL(/\/home/);
      await expect(page.getByText(EVENT_TITLE).first()).toBeVisible();
    }
  );

  test('the help page explains the app', { annotation: flow('misc.help') }, async ({ page }) => {
    await signIn(page, ME.email);
    await page.goto('/help');
    await expect(page.getByText('Nach unten ziehen')).toBeVisible();
  });

  test(
    'on a phone the tab bar and the "Mehr" panel navigate @mobile',
    { annotation: flow('misc.nav.mobile') },
    async ({ page }, testInfo) => {
      test.skip(testInfo.project.name !== 'mobile', 'phone layout only');
      await signIn(page, ME.email);
      await page.goto('/home');
      const tabs = page.getByRole('navigation', { name: 'Hauptnavigation' });
      await tabs.getByRole('link', { name: 'Termine' }).click();
      await expect(page).toHaveURL(/\/training\/list/);
      await expect(tabs.getByRole('link', { name: 'Termine' })).toHaveAttribute('aria-current', 'page');

      await tabs.getByRole('button', { name: 'Mehr' }).click();
      await page.getByRole('dialog').getByRole('button', { name: 'Gruppen' }).click();
      await expect(page).toHaveURL(/\/groups/);
      await expect(page.getByRole('dialog')).toBeHidden();

      // Opened again, the panel marks the page you are on.
      await tabs.getByRole('button', { name: 'Mehr' }).click();
      await expect(page.getByRole('dialog').getByRole('button', { name: 'Gruppen' })).toHaveAttribute(
        'aria-current',
        'page'
      );
    }
  );

  test(
    'on a phone the "Mehr" panel closes when dragged down @mobile',
    { annotation: flow('misc.nav.swipe') },
    async ({ page }, testInfo) => {
      test.skip(testInfo.project.name !== 'mobile', 'phone layout only');
      await signIn(page, ME.email);
      await page.goto('/home');
      await page.getByRole('navigation', { name: 'Hauptnavigation' }).getByRole('button', { name: 'Mehr' }).click();
      const panel = page.getByRole('dialog');
      await expect(panel).toBeVisible();
      // Measure once it has finished sliding in; mid-animation the finger could land beside it.
      const slidIn = () => panel.evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)));
      await slidIn();

      const box = (await panel.boundingBox())!;
      const x = box.x + box.width / 2;
      const y = box.y + 20;
      const cdp = await page.context().newCDPSession(page);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
      for (let step = 1; step <= 10; step++) {
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: y + step * 20 }] });
      }
      // Record the dimmed backdrop while the panel closes: once it starts fading it must not come back (it flickered).
      await page.evaluate(() => {
        const seen: number[] = ((window as unknown as { backdrop: number[] }).backdrop = []);
        const tick = () => {
          const el = document.querySelector('[data-slot=dialog-overlay]');
          if (!el) return;
          seen.push(Number(getComputedStyle(el).opacity));
          requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      });
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });

      await expect(panel).toBeHidden();
      await expect(page).toHaveURL(/\/home/);
      const backdrop = await page.evaluate(() => (window as unknown as { backdrop: number[] }).backdrop);
      expect(backdrop.slice(backdrop.findIndex((o) => o < 1)).every((o, i, all) => i === 0 || o <= all[i - 1])).toBe(
        true
      );

      // Opened again, it starts fully open, not where the finger let go.
      await page.getByRole('navigation', { name: 'Hauptnavigation' }).getByRole('button', { name: 'Mehr' }).click();
      await expect(panel).toBeVisible();
      await slidIn();
      await expect(panel).not.toHaveAttribute('style', /translateY/);
      await expect.poll(async () => (await panel.boundingBox())!.y).toBe(box.y);
    }
  );

  test.afterAll(async () => {
    try {
      await admin.from('events').delete().eq('id', EVENT);
      await admin.from('group_user_mapping').delete().eq('group', GROUP);
      await admin.from('group_features').delete().eq('group', GROUP);
      await admin.from('group_permissions').delete().eq('group', GROUP);
      await admin.from('event_group').delete().eq('id', GROUP);
      for (const id of Object.values(ids)) await admin.auth.admin.deleteUser(id);
    } catch {
      // best-effort
    }
  });
});
