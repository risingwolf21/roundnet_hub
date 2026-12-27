import { randomUUID } from 'node:crypto';
import { SupabaseClient } from '@supabase/supabase-js';
import { test, expect, flow } from './fixtures';
import { adminClient, ensureUser, grantUser, logPageOnFailure, signIn } from './helpers';

// Administration: dashboard, user management, change log, notifying a group, merging a guest player.
const stamp = Date.now();
const GROUP = randomUUID();
const GROUP_NAME = `E2E Admin Gruppe ${stamp}`;
const BOSS = { email: `e2e_adm_boss_${stamp}@test.com`, name: `E2E Vorstand ${stamp}` };
const MEMBER = { email: `e2e_adm_member_${stamp}@test.com`, name: `E2E Mitglied ${stamp}` };
const GUEST = `E2E Gast ${stamp}`;

let admin: SupabaseClient;
const ids: Record<string, string> = {};
let guestPlayer = '';

test.describe.configure({ mode: 'serial' });

test.describe('Administration', () => {
  test.beforeAll(async () => {
    admin = adminClient();
    for (const [k, u] of Object.entries({ BOSS, MEMBER })) ids[k] = await ensureUser(admin, u.email, u.name);
    await grantUser(admin, ids.BOSS, {
      feats: ['games'],
      perms: [
        'drinks.confirm.payments',
        'users.manage',
        'games.admin.merge_accounts',
        'admin.audit.view',
        'admin.changelog.view',
        'games.admin',
        'playerzone.refresh',
      ],
    });
    await admin.from('event_group').upsert({ id: GROUP, name: GROUP_NAME, access: 'hidden' }).throwOnError();
    await admin
      .from('group_user_mapping')
      .upsert([
        { user: ids.BOSS, group: GROUP, role: 'admin' },
        { user: ids.MEMBER, group: GROUP, role: 'user' },
      ])
      .throwOnError();
    const { data } = await admin
      .schema('games')
      .from('players')
      .insert({ display_name: GUEST })
      .select('player')
      .single()
      .throwOnError();
    guestPlayer = (data as { player: string }).player;
    // The dashboard's "waits for you" row needs an open payment; don't rely on the seed for it.
    await admin.from('payments').insert({ user: ids.MEMBER, amountToPay: 2, paymentState: 'Open' }).throwOnError();
  });

  test.afterEach(async ({ page }, testInfo) => logPageOnFailure(page, testInfo));

  test(
    'the admin dashboard shows the tiles the admin may use',
    { annotation: flow('admin.dashboard') },
    async ({ page }) => {
      await signIn(page, BOSS.email);
      await page.goto('/admin');
      // The "waits for you" row appears once the open payments are loaded.
      await page.getByRole('button', { name: /^Offene Zahlungen/ }).click();
      await expect(page).toHaveURL(/\/admin\/drinks\/payments/);
    }
  );

  test('a user manager renames a member', { annotation: flow('admin.users') }, async ({ page }) => {
    await signIn(page, BOSS.email);
    await page.goto('/admin/users');
    await page.getByText(MEMBER.name).first().click();
    const name = page.getByRole('dialog').locator('#displayName');
    await name.fill(`Umbenannt ${stamp}`);
    await page.getByRole('dialog').getByRole('button', { name: 'Änderungen speichern' }).click();
    await expect(page.getByText('Benutzer erfolgreich aktualisiert!')).toBeVisible();
    await expect
      .poll(
        async () => (await admin.from('user').select('displayName').eq('id', ids.MEMBER).single()).data?.displayName
      )
      .toBe(`Umbenannt ${stamp}`);
  });

  test("a games admin corrects a member's skill level", { annotation: flow('admin.startLevel') }, async ({ page }) => {
    await signIn(page, BOSS.email);
    await page.goto('/admin/users');
    await page.getByText(MEMBER.name).first().click();
    await page.getByRole('dialog').getByRole('combobox', { name: 'Spielstärke (Start der Hub-Wertung)' }).click();
    await page.getByRole('option', { name: 'Contender' }).click();
    await expect(page.getByText('Spielstärke gespeichert.')).toBeVisible();
    await expect
      .poll(
        async () =>
          (
            await admin
              .schema('games')
              .from('players')
              .select('start_level')
              .eq('linked_user_id', ids.MEMBER)
              .maybeSingle()
          ).data?.start_level
      )
      .toBe('contender');
  });

  test(
    'the women gap only takes whole numbers and asks before replaying all games',
    { annotation: flow('admin.womenGap') },
    async ({ page }) => {
      await signIn(page, BOSS.email);
      await page.goto('/admin/playerzone');
      const form = page.locator('form', { has: page.locator('#women-gap') });
      const field = form.getByLabel('Abstand in Punkten bei Index 1350');
      await expect(field).not.toHaveValue('');
      const before = await field.inputValue();
      await field.fill('5000');
      await expect(field).toHaveAttribute('aria-invalid', 'false');
      await form.getByRole('button', { name: 'Speichern' }).click();
      await expect(form.getByText('Bitte eine ganze Zahl von 0 bis 1000 eingeben.')).toBeVisible();
      await expect(field).toHaveAttribute('aria-invalid', 'true');
      // A valid value asks first; cancelling keeps the gap (saving would replay every game of the stack).
      await field.fill(String(Number(before) + 10));
      await form.getByRole('button', { name: 'Speichern' }).click();
      const confirm = page.getByRole('dialog', { name: /Abstand auf \d+ setzen/ });
      await confirm.getByRole('button', { name: 'Abbrechen' }).click();
      await expect(confirm).toBeHidden();
      await page.reload();
      await expect(field).toHaveValue(before);
    }
  );

  test(
    'the change log shows who changed what and filters by person',
    { annotation: flow('admin.audit') },
    async ({ page }) => {
      await signIn(page, BOSS.email);
      await page.goto('/admin');
      await page.getByText('Änderungsprotokoll').first().click();
      await expect(page).toHaveURL(/\/admin\/audit_log/);
      // The open payment from beforeAll, inserted by the service role; the member was renamed in the test above.
      const member = `Umbenannt ${stamp}`;
      await page.getByPlaceholder('Person oder Thema suchen').fill(member);
      await page
        .getByRole('button', { name: /System hat eine Zahlung angelegt/ })
        .first()
        .click();
      await page.getByRole('dialog').getByRole('button', { name: member }).click();
      await expect(page.getByRole('radio', { name: `Von ${member}` })).toBeVisible();
      // Filtered to the member, everything about them shows, including the rename.
      await expect(page.getByRole('button', { name: /hat ein Profil geändert/ }).first()).toBeVisible();
    }
  );

  test(
    'the changelog shows what each version brought, only with its own permission',
    { annotation: flow('admin.changelog') },
    async ({ page }) => {
      // The page loads the file from GitHub; a fixed one keeps the test independent of releases.
      const pr = (number: number) => `[#${number}](https://github.com/risingwolf21/roundnet_hub/pull/${number})`;
      await page.route('https://raw.githubusercontent.com/**', (route) =>
        route.fulfill({
          headers: { 'access-control-allow-origin': '*' },
          body: `# Changelog\n\n## 9.9.2 (2026-12-24 22:07)\n\n- **Newest change** (${pr(2)}): with details.\n\n## 9.9.1 (2026-12-20 10:00)\n\n- **Older change** (${pr(1)})\n`,
        })
      );
      await signIn(page, BOSS.email);
      await page.goto('/admin');
      await page.getByText('Changelog', { exact: true }).click();
      await expect(page).toHaveURL(/\/admin\/changelog/);
      await expect(page.getByRole('link', { name: /Newest change/ })).toHaveAttribute('href', /\/pull\/2$/);
      await expect(page.getByText('with details.')).toBeVisible();
      await expect(page.getByText('Older change')).toBeHidden();
      await page.getByRole('button', { name: /9\.9\.1/ }).click();
      await expect(page.getByText('Older change')).toBeVisible();

      await admin
        .from('user_direct_grants')
        .delete()
        .match({ user: ids.BOSS, kind: 'perm', key: 'admin.changelog.view' })
        .throwOnError();
      await page.reload();
      await expect(page.getByRole('heading', { name: 'Halt!' })).toBeVisible();
      await page.goto('/admin');
      await expect(page.getByText('Änderungsprotokoll').first()).toBeVisible();
      await expect(page.getByText('Changelog', { exact: true })).toBeHidden();
    }
  );

  test(
    'admin pages lead back to the overview, which stays marked in the sidebar',
    { annotation: flow('admin.nav') },
    async ({ page }, testInfo) => {
      await signIn(page, BOSS.email);
      await page.goto('/admin/users');
      // Phones show the sidebar only as a drawer, so the marker is checked where the sidebar is always on screen.
      if (testInfo.project.name !== 'mobile') {
        await expect(page.locator('[data-sidebar="menu-button"][data-active]')).toHaveText(/Übersicht/);
      }
      await page.getByRole('button', { name: 'Zurück' }).click();
      await expect(page).toHaveURL(/\/admin$/);
    }
  );

  test(
    'on a phone the "Mehr" panel lists the admin tools @mobile',
    { annotation: flow('admin.nav.mobile') },
    async ({ page }, testInfo) => {
      test.skip(testInfo.project.name !== 'mobile', 'phone layout only');
      await signIn(page, BOSS.email);
      await page.goto('/home');
      // The open payment puts a dot on "Mehr".
      const more = page.getByRole('navigation', { name: 'Hauptnavigation' }).getByRole('button', { name: 'Mehr' });
      await expect(more.getByLabel('Offene Aufgaben')).toBeVisible();
      await more.click();
      const panel = page.getByRole('dialog');
      await expect(panel.getByRole('button', { name: /Benutzer verwalten/ })).toBeVisible();
      // Only the tools the admin may use.
      await expect(panel.getByRole('button', { name: /Berechtigungen/ })).toHaveCount(0);
      await panel.getByRole('button', { name: /Zahlungen verwalten/ }).click();
      await expect(page).toHaveURL(/\/admin\/drinks\/payments/);
    }
  );

  test(
    'a games admin merges a guest player into a member account',
    { annotation: flow('admin.merge') },
    async ({ page }) => {
      await signIn(page, BOSS.email);
      await page.goto('/admin/merge_accounts');
      const row = page.locator('[data-slot="item"]', { hasText: GUEST });
      await row.getByRole('button', { name: 'Zuordnen' }).click();
      // The picker filters by display name (renamed in the previous test) — pick the row by e-mail.
      await page.getByRole('dialog').getByText(MEMBER.email, { exact: true }).click();
      await page.getByRole('button', { name: 'Bestätigen' }).click();
      await expect(page.getByText('Die Accounts wurden erfolgreich gemerged!')).toBeVisible();
      await expect(row).toHaveCount(0);
    }
  );

  test.afterAll(async () => {
    try {
      await admin.schema('games').from('players').delete().eq('player', guestPlayer);
      await admin.from('payments').delete().eq('user', ids.MEMBER);
      await admin.from('group_user_mapping').delete().eq('group', GROUP);
      await admin.from('event_group').delete().eq('id', GROUP);
      for (const id of Object.values(ids)) {
        await admin.from('user_direct_grants').delete().eq('user', id);
        await admin.auth.admin.deleteUser(id);
      }
    } catch {
      // best-effort
    }
  });
});
