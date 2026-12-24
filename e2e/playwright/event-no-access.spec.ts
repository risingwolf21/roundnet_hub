import { SupabaseClient } from '@supabase/supabase-js';
import { test, expect, flow } from './fixtures';
import { adminClient, ensureUser, grantGroup, logPageOnFailure, signIn } from './helpers';

// Opening an event link without access: instead of "feature locked" or "not loaded", the page
// names the event's group and lets the user join it (or ask to).
const stamp = Date.now();
const OPEN = `E2E NA Offen ${stamp}`;
const APPROVAL = `E2E NA Anfrage ${stamp}`;
const HIDDEN = `E2E NA Versteckt ${stamp}`;
const LONER = { email: `e2e_na_loner_${stamp}@test.com`, name: `E2E Ohne Gruppe ${stamp}` };
const NEWCOMER = { email: `e2e_na_new_${stamp}@test.com`, name: `E2E Neu ${stamp}` };
const OTHER = { email: `e2e_na_other_${stamp}@test.com`, name: `E2E Andere Gruppe ${stamp}` };

let admin: SupabaseClient;
const users: Record<string, string> = {};
const groups: Record<string, string> = {};
const events: Record<string, string> = {};

const role = async (user: string, group: string) => {
  const { data } = await admin
    .from('group_user_mapping')
    .select('role')
    .eq('user', user)
    .eq('group', group)
    .maybeSingle();
  return (data as { role?: string } | null)?.role ?? null;
};

test.describe.configure({ mode: 'serial' });

test.describe('Event-Link ohne Zugriff', () => {
  test.beforeAll(async () => {
    admin = adminClient();
    users.LONER = await ensureUser(admin, LONER.email, LONER.name);
    users.NEWCOMER = await ensureUser(admin, NEWCOMER.email, NEWCOMER.name);
    users.OTHER = await ensureUser(admin, OTHER.email, OTHER.name);

    const { data } = await admin
      .from('event_group')
      .insert([
        { name: OPEN, access: 'open' },
        { name: APPROVAL, access: 'request' },
        { name: HIDDEN, access: 'hidden' },
        { name: `E2E NA Eigene ${stamp}`, access: 'open' },
      ])
      .select('id,name')
      .throwOnError();
    for (const g of data!) groups[g.name] = g.id;
    for (const id of Object.values(groups)) await grantGroup(admin, id, { feats: ['events'] });
    // OTHER sees trainings, but only of their own group.
    await admin
      .from('group_user_mapping')
      .insert({ user: users.OTHER, group: groups[`E2E NA Eigene ${stamp}`], role: 'user' })
      .throwOnError();

    const start = new Date(Date.now() + 3 * 86400000);
    const end = new Date(start.getTime() + 2 * 3600000);
    for (const name of [OPEN, APPROVAL, HIDDEN]) {
      const { data: ev } = await admin
        .from('events')
        .insert({
          key: `e2e-na-${name}`,
          title: `Training ${name}`,
          description: '—',
          group: groups[name],
          startingDateTime: start.toISOString(),
          endDateTime: end.toISOString(),
        })
        .select('id')
        .single()
        .throwOnError();
      events[name] = ev!.id;
    }
  });

  test.afterEach(async ({ page }, testInfo) => logPageOnFailure(page, testInfo));

  test(
    "without any group: join the event's group and the event opens",
    { annotation: flow('events.noaccess.join') },
    async ({ page }) => {
      await signIn(page, LONER.email);
      await page.goto(`/training/event/${events[OPEN]}`);

      await expect(page.getByText(`Du bist nicht in der Gruppe „${OPEN}“`)).toBeVisible();
      await expect(page.getByText(`Training ${OPEN}`)).toBeVisible();
      await expect(page.getByText('Feature nicht freigeschaltet')).toHaveCount(0);

      await page.getByRole('button', { name: 'Gruppe beitreten' }).click();
      await expect.poll(() => role(users.LONER, groups[OPEN])).toBe('user');
      await expect(page.getByRole('tab', { name: 'Teilnehmer' })).toBeVisible();
    }
  );

  test(
    'the events list without any group: ask to join there, the start page shows the request @mobile',
    { annotation: flow('events.noaccess.list') },
    async ({ page }) => {
      await signIn(page, NEWCOMER.email);
      await page.goto('/training/list');

      await expect(page.getByText('Tritt zuerst einer Gruppe bei')).toBeVisible();
      await expect(page.getByText('Feature nicht freigeschaltet')).toHaveCount(0);

      const row = page.locator('[data-slot="item"]', { has: page.getByText(APPROVAL, { exact: true }) });
      await row.getByRole('button', { name: 'Anfragen' }).click();
      await expect.poll(() => role(users.NEWCOMER, groups[APPROVAL])).toBe('joinRequested');
      await expect(page.getByText('Deine Anfrage wartet auf einen Admin')).toBeVisible();

      await page.goto('/home');
      await expect(page.getByText('Deine Anfrage wartet auf einen Admin')).toBeVisible();
    }
  );

  test(
    'in another group: request to join, the request stays visible @mobile',
    { annotation: flow('events.noaccess.request') },
    async ({ page }) => {
      await signIn(page, OTHER.email);
      await page.goto(`/training/event/${events[APPROVAL]}`);

      await expect(page.getByText(`Du bist nicht in der Gruppe „${APPROVAL}“`)).toBeVisible();
      await page.getByRole('button', { name: 'Beitritt anfragen' }).click();
      await expect.poll(() => role(users.OTHER, groups[APPROVAL])).toBe('joinRequested');
      await expect(page.getByRole('button', { name: 'Anfrage gesendet' })).toBeDisabled();

      await page.reload();
      await expect(page.getByRole('button', { name: 'Anfrage gesendet' })).toBeDisabled();
      await expect(page.getByText('Du siehst das Event, sobald ein Admin dich annimmt.')).toBeVisible();
    }
  );

  test(
    'a hidden group: ask an admin, no join button',
    { annotation: flow('events.noaccess.hidden') },
    async ({ page }) => {
      await signIn(page, OTHER.email);
      await page.goto(`/training/event/${events[HIDDEN]}`);

      await expect(page.getByText(`Du bist nicht in der Gruppe „${HIDDEN}“`)).toBeVisible();
      await expect(page.getByText(/Frag einen Admin der Gruppe/)).toBeVisible();
      await expect(page.getByRole('button', { name: /Gruppe beitreten|Beitritt anfragen|Gruppe ansehen/ })).toHaveCount(
        0
      );
    }
  );

  test.afterAll(async () => {
    try {
      const ids = Object.values(groups);
      await admin.from('events').delete().in('group', ids);
      await admin.from('group_user_mapping').delete().in('group', ids);
      await admin.from('group_features').delete().in('group', ids);
      await admin.from('event_group').delete().in('id', ids);
      for (const id of Object.values(users)) await admin.auth.admin.deleteUser(id);
    } catch {
      // best-effort
    }
  });
});
