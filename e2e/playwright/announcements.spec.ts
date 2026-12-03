import { randomUUID } from 'node:crypto';
import { SupabaseClient } from '@supabase/supabase-js';
import { test, expect, flow } from './fixtures';
import { adminClient, ensureUser, grantGroup, grantUser, logPageOnFailure, signIn } from './helpers';

// Announcements: a holder of announcements.create posts to their group, a member gets the push and
// reads it from the home page, the author sees who has read it, edits and deletes it.
const stamp = Date.now();
const GROUP = randomUUID();
const GROUP_NAME = `E2E Ankündigungsgruppe ${stamp}`;
const TITLE = `E2E Spieltag ${stamp}`;
const POSTER = { email: `e2e_an_poster_${stamp}@test.com`, name: `E2E Ansagerin ${stamp}` };
const MEMBER = { email: `e2e_an_member_${stamp}@test.com`, name: `E2E Leserin ${stamp}` };

let admin: SupabaseClient;
const ids: Record<string, string> = {};
let announcementId = '';
// 2×2 PNG, small enough to inline; the app turns it into a JPEG before uploading.
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAEElEQVR4nGP4z8AARAwQCgAf7gP9i18U1AAAAABJRU5ErkJggg==', 'base64');

test.describe.configure({ mode: 'serial' });

test.describe('Announcements', () => {
  test.beforeAll(async () => {
    admin = adminClient();
    for (const [k, u] of Object.entries({ POSTER, MEMBER })) ids[k] = await ensureUser(admin, u.email, u.name);
    await admin.from('event_group').upsert({ id: GROUP, name: GROUP_NAME, visible: false }).throwOnError();
    await grantGroup(admin, GROUP, { feats: ['announcements'] });
    await grantUser(admin, ids.POSTER, { perms: ['announcements.create'] });
    await admin.from('group_user_mapping').upsert([
      { user: ids.POSTER, group: GROUP, role: 'user' },
      { user: ids.MEMBER, group: GROUP, role: 'user' },
    ]).throwOnError();
  });

  test.afterAll(async () => {
    const { data: images } = await admin.from('announcement_images').select('path, announcements!inner(author)').eq('announcements.author', ids.POSTER);
    if (images?.length) await admin.storage.from('announcement').remove(images.map((x: { path: string }) => x.path));
    await admin.from('announcements').delete().eq('author', ids.POSTER);
  });

  test.afterEach(async ({ page }, testInfo) => logPageOnFailure(page, testInfo));

  test('a holder of the right posts to their group, members get one push', { annotation: flow('announcements.create') }, async ({ page }) => {
    await signIn(page, POSTER.email);
    await page.goto('/announcements/list');
    await page.getByRole('button', { name: 'Ankündigung erstellen' }).click();

    await page.getByRole('button', { name: 'Senden', exact: true }).click();
    await expect(page.getByText('Wähle mindestens eine Gruppe.')).toBeVisible();

    await page.getByRole('button', { name: 'Gruppe', exact: true }).click();
    await page.getByText(GROUP_NAME, { exact: true }).click();
    await page.locator('#announcement-title').fill(TITLE);
    await page.locator('#announcement-body').fill('Treffpunkt 8:15 Uhr, Plan: https://example.org/plan');
    await page.getByRole('button', { name: 'An 1 Person senden' }).click();

    await expect(page).toHaveURL(/\/announcements\/[0-9a-f-]{36}/);
    await expect(page.getByRole('heading', { name: TITLE })).toBeVisible();
    await expect(page.getByRole('link', { name: 'https://example.org/plan' })).toBeVisible();
    announcementId = page.url().split('/').pop()!;

    await expect.poll(async () => {
      const { data } = await admin.schema('notifications').from('notifications').select('user')
        .eq('topic', 'announcement.created').eq('source_id', announcementId);
      return (data ?? []).map((x: { user: string }) => x.user);
    }).toEqual([ids.MEMBER]);
  });

  test('a member reads it from the home page @mobile', { annotation: flow('announcements.read') }, async ({ page }) => {
    await signIn(page, MEMBER.email);
    await page.goto('/home');
    const card = page.getByRole('region', { name: 'Neue Ankündigung' });
    await expect(card.getByText(TITLE)).toBeVisible();
    await card.getByRole('button', { name: 'Lesen' }).click();

    await expect(page).toHaveURL(new RegExp(`/announcements/${announcementId}`));
    await expect(page.getByRole('heading', { name: TITLE })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Bearbeiten' })).toHaveCount(0);
    await expect.poll(async () =>
      (await admin.from('announcement_reads').select('user').eq('announcement', announcementId).eq('user', ids.MEMBER)).data?.length
    ).toBe(1);
  });

  test('the author sees who has read it', { annotation: flow('announcements.readStatus') }, async ({ page }) => {
    await signIn(page, POSTER.email);
    await page.goto(`/announcements/${announcementId}`);
    await page.getByRole('button', { name: /Gelesen von 1 \/ 1/ }).click();
    await expect(page.getByRole('dialog').getByText(MEMBER.name)).toBeVisible();
  });

  test('an announcement with an image shows it and opens the viewer', { annotation: flow('announcements.images') }, async ({ page }) => {
    await signIn(page, POSTER.email);
    await page.goto('/announcements/list');
    await page.getByRole('button', { name: 'Ankündigung erstellen' }).click();
    await page.getByRole('button', { name: 'Gruppe', exact: true }).click();
    await page.getByText(GROUP_NAME, { exact: true }).click();
    await page.locator('#announcement-title').fill(`${TITLE} mit Bild`);
    await page.locator('#announcement-images').setInputFiles({ name: 'plan.png', mimeType: 'image/png', buffer: PNG });
    await expect(page.getByRole('img', { name: 'Bild 1' })).toBeVisible();
    await expect(page.getByText('Bilder · 1 / 4')).toBeVisible();
    await page.getByRole('button', { name: 'An 1 Person senden' }).click();

    await expect(page.getByRole('heading', { name: `${TITLE} mit Bild` })).toBeVisible();
    const id = page.url().split('/').pop()!;
    const open = page.getByRole('button', { name: 'Bild 1 von 1 öffnen' });
    await expect(open).toBeVisible();
    await expect.poll(() => open.locator('img').evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth)).toBeGreaterThan(0);
    const { data: rows } = await admin.from('announcement_images').select('path, position').eq('announcement', id);
    expect(rows).toEqual([{ path: expect.stringMatching(new RegExp(`^${id}/[0-9a-f-]{36}\\.jpg$`)), position: 0 }]);

    await open.click();
    const viewer = page.getByRole('dialog');
    await expect(viewer.getByText('1 / 1')).toBeVisible();
    await expect(viewer.getByRole('img', { name: 'Bild 1' })).toBeVisible();
    await viewer.getByRole('button', { name: 'Schließen' }).click();
    await expect(viewer).toHaveCount(0);
  });

  test('the author edits and deletes it', { annotation: flow('announcements.manage') }, async ({ page }) => {
    await signIn(page, POSTER.email);
    await page.goto(`/announcements/${announcementId}`);
    await page.getByRole('button', { name: 'Bearbeiten' }).click();
    await page.locator('#announcement-title').fill(`${TITLE} (neu)`);
    await page.getByRole('button', { name: 'Speichern' }).click();
    await expect(page.getByRole('heading', { name: `${TITLE} (neu)` })).toBeVisible();
    await expect(page.getByText(/bearbeitet/)).toBeVisible();

    await page.getByRole('button', { name: 'Ankündigung löschen' }).click();
    await page.getByRole('button', { name: 'Bestätigen' }).click();
    await expect(page).toHaveURL(/\/announcements\/list/);
    await expect.poll(async () => (await admin.from('announcements').select('id').eq('id', announcementId)).data?.length).toBe(0);
  });
});
