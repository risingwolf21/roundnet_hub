import { assertEquals } from '@std/assert';
import { createClient } from 'supabase';
import { buildCalendar, type FeedEvent } from '../ical/calendar.ts';

const event = (title: string, unanswered: boolean): FeedEvent => ({
  id: title,
  title,
  description: '',
  startingDateTime: '2026-12-24T18:00:00Z',
  endDateTime: '2026-12-24T20:00:00Z',
  place: 'null',
  unanswered,
});

const titlesIn = (calendar: string) => calendar.split('\r\n').filter((line) => line.startsWith('SUMMARY:'));

Deno.test('only events without an answer are marked in their title', () => {
  const calendar = buildCalendar([event('Zugesagt', false), event('Offen', true)], true);
  assertEquals(titlesIn(calendar), ['SUMMARY:Zugesagt', 'SUMMARY:Offen (ohne Antwort)']);
});

// Integration test against the local stack (`supabase start` incl. edge runtime), like edgeFunctionAuthz.test.ts.
const API_URL = Deno.env.get('API_URL') ?? Deno.env.get('SUPABASE_URL');
const ANON_KEY = Deno.env.get('ANON_KEY') ?? Deno.env.get('SUPABASE_ANON_KEY');
const SERVICE_ROLE_KEY = Deno.env.get('SERVICE_ROLE_KEY') ?? Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');

Deno.test({
  name: 'the feed answers 404 for an unknown token and a calendar for a known one',
  ignore: !(API_URL && ANON_KEY && SERVICE_ROLE_KEY),
  sanitizeOps: false,
  sanitizeResources: false,
  fn: async () => {
    const service = createClient(API_URL!, SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
    const { data: created, error } = await service.auth.admin.createUser({
      email: `ical-${crypto.randomUUID().slice(0, 8)}@example.com`,
      password: 'initial-password-123',
      email_confirm: true,
    });
    if (error || !created.user) throw error ?? new Error('createUser failed');
    const token = crypto.randomUUID();
    try {
      const { error: tokenError } = await service.from('calendar_feed_tokens').insert({ user: created.user.id, token });
      if (tokenError) throw tokenError;

      const feed = (feedToken: string) =>
        fetch(`${API_URL}/functions/v1/ical/${feedToken}/all.ics`, {
          headers: { Authorization: `Bearer ${ANON_KEY}` },
        });

      const unknown = await feed(crypto.randomUUID());
      await unknown.body?.cancel();
      assertEquals(unknown.status, 404);

      const known = await feed(token);
      assertEquals(known.status, 200);
      assertEquals((await known.text()).startsWith('BEGIN:VCALENDAR'), true);
    } finally {
      await service.auth.admin.deleteUser(created.user.id);
    }
  },
});
