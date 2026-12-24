import { SupabaseClient } from '@supabase/supabase-js';
import { test, expect, flow } from './fixtures';
import { adminClient, ensureUser, grantGroup, logPageOnFailure, signIn } from './helpers';

// Coach page (/coaching): a coach (member of the "Trainer" group with feature `coaching` and
// event.signup.trainer) sees trainings of their groups and of visible subgroups, takes one with one
// tap, and withdraws on the event page even without being a member of the subgroup.
const stamp = Date.now();
const PARENT = 'c0ac0000-0000-0000-0000-0000000000a1';
const SUB = 'c0ac0000-0000-0000-0000-0000000000a2';
const TRAINERS = 'c0ac0000-0000-0000-0000-0000000000a3';
const EVENT_SUB = 'c0ac0000-0000-0000-0000-0000000000e1';
const EVENT_PARENT = 'c0ac0000-0000-0000-0000-0000000000e2';
const EVENT_PARTY = 'c0ac0000-0000-0000-0000-0000000000e3';
const TITLE_SUB = `E2E Coaching Sub ${stamp}`;
const TITLE_PARENT = `E2E Coaching Parent ${stamp}`;
const TITLE_PARTY = `E2E Coaching Party ${stamp}`;
const coachEmail = `e2e_coach_${stamp}@test.com`;
const otherEmail = `e2e_coach_other_${stamp}@test.com`;

let admin: SupabaseClient;
let coachId = '';
let otherId = '';

const stateFor = async (eventId: string, userId: string) => {
  const { data } = await admin
    .from('event_attendance_user_mapping')
    .select('state')
    .eq('event', eventId)
    .eq('user', userId)
    .maybeSingle();
  return (data as { state?: string } | null)?.state ?? null;
};

test.describe.configure({ mode: 'serial' });

test.describe('Coach page', () => {
  test.beforeAll(async () => {
    admin = adminClient();
    await admin
      .from('event_group')
      .upsert([
        { id: PARENT, name: `Coaching Parent ${stamp}`, access: 'open' },
        { id: TRAINERS, name: `Coaching Trainer ${stamp}`, access: 'hidden' },
      ])
      .throwOnError();
    await admin
      .from('event_group')
      .upsert([{ id: SUB, name: `Coaching Sub ${stamp}`, access: 'open', parent_group: PARENT }])
      .throwOnError();
    await grantGroup(admin, PARENT, { feats: ['events'] });
    await grantGroup(admin, TRAINERS, { feats: ['coaching'], perms: ['event.signup.trainer'] });

    coachId = await ensureUser(admin, coachEmail, 'Coach');
    otherId = await ensureUser(admin, otherEmail, `Kollegin ${stamp}`);
    await admin
      .from('group_user_mapping')
      .upsert([
        { user: coachId, group: PARENT, role: 'user' },
        { user: coachId, group: TRAINERS, role: 'user' },
        { user: otherId, group: PARENT, role: 'user' },
      ])
      .throwOnError();

    const now = Date.now();
    const start = new Date(now + 2 * 864e5).toISOString();
    const end = new Date(now + 2 * 864e5 + 2 * 36e5).toISOString();
    await admin
      .from('events')
      .upsert([
        {
          id: EVENT_SUB,
          title: TITLE_SUB,
          description: '—',
          startingDateTime: start,
          endDateTime: end,
          group: SUB,
          needs_trainer: true,
        },
        {
          id: EVENT_PARENT,
          title: TITLE_PARENT,
          description: '—',
          startingDateTime: start,
          endDateTime: end,
          group: PARENT,
          needs_trainer: true,
        },
        {
          id: EVENT_PARTY,
          title: TITLE_PARTY,
          description: '—',
          startingDateTime: start,
          endDateTime: end,
          group: PARENT,
          needs_trainer: false,
        },
      ])
      .throwOnError();
    await admin.from('event_attendance_user_mapping').delete().in('event', [EVENT_SUB, EVENT_PARENT, EVENT_PARTY]);
    await admin
      .from('event_attendance_user_mapping')
      .insert({ user: otherId, event: EVENT_PARENT, state: 'AttendingAsTrainer' })
      .throwOnError();
  });

  test.afterEach(async ({ page }, testInfo) => logPageOnFailure(page, testInfo));

  test(
    'a coach sees who coaches each training and takes a subgroup training with one tap',
    { annotation: flow('attendance.coaching') },
    async ({ page }) => {
      await signIn(page, coachEmail);
      await page.goto('/coaching');
      // Phones show list rows, wide screens a table: the row is whichever holds the title.
      const row = (title: string) => page.locator('[data-slot="item"], tr').filter({ hasText: title });

      await expect(row(TITLE_PARENT).getByText(`Kollegin ${stamp}`)).toBeVisible();
      await expect(row(TITLE_SUB).getByText('Noch kein Trainer', { exact: true })).toBeVisible();
      // An event switched to "Trainer benötigt" off is not listed.
      await expect(page.getByText(TITLE_PARTY)).toHaveCount(0);

      await row(TITLE_SUB).getByRole('button', { name: 'Als Trainer übernehmen' }).click();
      await expect.poll(() => stateFor(EVENT_SUB, coachId)).toBe('AttendingAsTrainer');
      await expect(row(TITLE_SUB).getByText('Trainer', { exact: true })).toBeVisible();
    }
  );

  test(
    'the calendar preview shows a training taken in a subgroup the coach is no member of',
    { annotation: flow('profile.calendar') },
    async ({ page }) => {
      await admin
        .from('event_attendance_user_mapping')
        .upsert({ event: EVENT_SUB, user: coachId, state: 'AttendingAsTrainer' })
        .throwOnError();
      await signIn(page, coachEmail);
      await page.goto('/user/calendar');
      await expect(page.getByRole('listitem').filter({ hasText: TITLE_SUB })).toBeVisible();
    }
  );

  test(
    'a coach who is no member of the subgroup withdraws on the event page',
    { annotation: flow('attendance.coaching.withdraw') },
    async ({ page }) => {
      await signIn(page, coachEmail);
      await page.goto(`/coaching/event/${EVENT_SUB}`);
      await expect(page.getByText('Als Trainer:in zugesagt', { exact: true })).toBeVisible();
      await page.getByRole('button', { name: 'Absagen', exact: true }).click();
      await expect.poll(() => stateFor(EVENT_SUB, coachId)).toBe('Declined');
      await expect(page.getByRole('button', { name: 'Als Trainer teilnehmen', exact: true })).toBeVisible();
    }
  );

  test.afterAll(async () => {
    try {
      const events = [EVENT_SUB, EVENT_PARENT, EVENT_PARTY];
      await admin.from('event_attendance_user_mapping').delete().in('event', events);
      await admin.from('events').delete().in('id', events);
      await admin.from('group_user_mapping').delete().in('group', [PARENT, SUB, TRAINERS]);
      await admin.from('group_features').delete().in('group', [PARENT, TRAINERS]);
      await admin.from('group_permissions').delete().eq('group', TRAINERS);
      await admin.from('event_group').delete().in('id', [SUB]);
      await admin.from('event_group').delete().in('id', [PARENT, TRAINERS]);
      for (const id of [coachId, otherId]) if (id) await admin.auth.admin.deleteUser(id);
    } catch {
      // best-effort
    }
  });
});
