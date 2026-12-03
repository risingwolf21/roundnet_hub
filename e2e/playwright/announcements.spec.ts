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
const COMMENT = `Fährt jemand mit dem Auto? ${stamp}`;
const REPLY = `Ja, ich habe noch Plätze. ${stamp}`;

let admin: SupabaseClient;
const ids: Record<string, string> = {};
let announcementId = '';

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

  test('a member reacts, switches and sees who reacted', { annotation: flow('announcements.react') }, async ({ page }) => {
    const reaction = async () =>
      (await admin.from('announcement_reactions').select('emoji').eq('announcement', announcementId).eq('user', ids.MEMBER)).data?.map((x) => x.emoji);
    await signIn(page, MEMBER.email);
    await page.goto(`/announcements/${announcementId}`);

    await page.getByRole('button', { name: 'Reaktion hinzufügen' }).click();
    await page.getByRole('radio', { name: 'Daumen hoch' }).click();
    await expect(page.getByRole('button', { name: 'Daumen hoch, 1, du hast reagiert' })).toBeVisible();
    await expect.poll(reaction).toEqual(['👍']);

    // One reaction per person: another emoji replaces it.
    await page.getByRole('button', { name: 'Reaktion hinzufügen' }).click();
    await page.getByRole('radio', { name: 'Party' }).click();
    await expect(page.getByRole('button', { name: 'Party, 1, du hast reagiert' })).toBeVisible();
    await expect(page.getByRole('button', { name: /^Daumen hoch/ })).toHaveCount(0);
    await expect.poll(reaction).toEqual(['🎉']);

    await page.getByRole('button', { name: 'Party, 1, du hast reagiert' }).click();
    await expect(page.getByRole('dialog').getByText(`${MEMBER.name} (du)`)).toBeVisible();
  });

  test('a member comments', { annotation: flow('announcements.comment') }, async ({ page }) => {
    await signIn(page, MEMBER.email);
    await page.goto(`/announcements/${announcementId}`);
    await expect(page.getByText('Noch keine Kommentare')).toBeVisible();
    await page.getByPlaceholder('Kommentar schreiben…').fill(COMMENT);
    await page.getByRole('button', { name: 'Kommentar senden' }).click();
    await expect(page.getByText(COMMENT, { exact: true })).toBeVisible();

    await expect.poll(async () => {
      const { data } = await admin.schema('notifications').from('notifications').select('user')
        .eq('topic', 'announcement.comment.created').eq('source_id', announcementId);
      return (data ?? []).map((x: { user: string }) => x.user);
    }).toEqual([ids.POSTER]);
  });

  test('the author replies, deletes a comment and turns comments off', { annotation: flow('announcements.comment') }, async ({ page }) => {
    await signIn(page, POSTER.email);
    await page.goto(`/announcements/${announcementId}`);
    await page.getByRole('button', { name: 'Antworten' }).click();
    await expect(page.getByText(`Antwort an ${MEMBER.name}`)).toBeVisible();
    await page.getByPlaceholder('Kommentar schreiben…').fill(REPLY);
    await page.getByRole('button', { name: 'Kommentar senden' }).click();
    await expect(page.getByText(REPLY, { exact: true })).toBeVisible();
    await expect.poll(async () => {
      const { data } = await admin.schema('notifications').from('notifications').select('user')
        .eq('topic', 'announcement.comment.created').eq('source_id', announcementId).eq('user', ids.MEMBER);
      return data?.length;
    }).toBe(1);

    // Deleting the member's comment takes the reply with it.
    // The outer article holds the reply too; its own delete button comes last.
    await page.getByRole('article').filter({ hasText: COMMENT }).getByRole('button', { name: 'Kommentar löschen' }).last().click();
    await page.getByRole('button', { name: 'Bestätigen' }).click();
    await expect(page.getByText(COMMENT, { exact: true })).toHaveCount(0);
    await expect(page.getByText(REPLY, { exact: true })).toHaveCount(0);

    await page.getByRole('button', { name: 'Bearbeiten' }).click();
    await page.getByRole('switch', { name: /Kommentare erlauben/ }).click();
    await page.getByRole('button', { name: 'Speichern' }).click();
    await expect(page.getByText('Kommentare sind für diese Ankündigung ausgeschaltet.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Kommentar senden' })).toHaveCount(0);
    await expect.poll(async () => (await admin.from('announcements').select('comments_enabled').eq('id', announcementId).single()).data?.comments_enabled).toBe(false);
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
