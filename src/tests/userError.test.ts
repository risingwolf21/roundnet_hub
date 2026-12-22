import { describe, expect, it } from 'vitest';
import { PostgrestError } from '@supabase/postgrest-js';
import i18n from 'i18next';
import de from '@/translation/locales/translation.de.json';
import { errorReason, userErrorMessage } from '@/lib/userError';

await i18n.init({ lng: 'de', resources: { de: { translation: de } } });

const pg = (message: string, code = 'P0001', hint = '') => new PostgrestError({ message, code, hint, details: '' });

describe('userErrorMessage', () => {
  it.each([
    [pg('announcements are off in one of the groups', '42501'), de.errors.reasons.announcementsOff],
    [pg('not a member of every group', '42501'), de.errors.reasons.notMemberOfEveryGroup],
    [pg("forbidden: not a member of the event's group", '42501'), de.errors.reasons.notGroupMember],
    [pg('forbidden (not group admin)', '42501'), de.errors.reasons.notGroupAdmin],
    [pg('event closed: cannot change attendance', '22023'), de.errors.reasons.eventClosed],
    [pg('Maximum points per day already reached'), de.errors.reasons.challengeDayLimit],
    [pg('count must be > 0', '22023'), de.errors.reasons.mustBePositive],
    [pg('shop: out of stock', '22023', 'shop_out_of_stock'), de.errors.reasons.shopOutOfStock],
    [pg('shop: round is closed', '22023', 'shop_round_closed'), de.errors.reasons.shopRoundClosed],
    [pg('shop: Name is required', '22023', 'shop_field_invalid'), de.errors.reasons.shopFieldInvalid],
    [pg('shop: order already paid or handed out', '22023', 'shop_order_locked'), de.errors.reasons.shopOrderLocked],
    [pg('trial event limit reached (2)', 'P0001', 'trial_event_limit_reached'), de.trials.errors.limitReached],
    [
      pg('duplicate key value violates unique constraint "group_user_mapping_pkey"', '23505'),
      de.errors.reasons.duplicate,
    ],
    [pg('new row violates row-level security policy for table "event_series"', '42501'), de.errors.reasons.forbidden],
    [pg('JWT expired', 'PGRST303'), de.errors.reasons.sessionExpired],
    [pg('Could not find the function public.x(p) in the schema cache', 'PGRST202'), de.errors.reasons.appOutdated],
    [new TypeError('Failed to fetch'), de.errors.reasons.offline],
    // Supabase can also hand back plain objects instead of Error instances.
    [{ message: 'permission denied for table group_user_mapping', code: '42501' }, de.errors.reasons.forbidden],
  ])('explains %s', (error, expected) => {
    expect(userErrorMessage(error, 'errors.mutation')).toBe(expected);
  });

  it('falls back to the given message for anything unknown, without the raw text', () => {
    expect(userErrorMessage(pg('relation "x" does not exist', '42P01'), 'errors.mutation')).toBe(de.errors.mutation);
    expect(userErrorMessage(undefined, 'errors.query')).toBe(de.errors.query);
  });

  it('errorReason gives the reason alone, or a generic hint', () => {
    expect(errorReason(pg('forbidden', '42501'))).toBe(de.errors.reasons.forbidden);
    expect(errorReason(new Error('boom'))).toBe(de.errors.reasons.unknown);
  });
});
