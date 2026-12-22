import { NETWORK_FAILURES } from '@/lib/sentryEvent';
import { t } from 'i18next';

type ErrorFields = { message: string; code: string; hint: string };

const fields = (error: unknown): ErrorFields => {
  const e = (typeof error === 'object' && error !== null ? error : {}) as Record<string, unknown>;
  const text = (value: unknown) => (typeof value === 'string' ? value : '');
  return { message: text(e.message), code: text(e.code), hint: text(e.hint) };
};

// Reasons the backend gives on purpose (raise exception in the database, RLS, PostgREST codes), most specific first.
// Only our own texts reach the user; the raw message stays in Sentry.
const REASONS: { match: (e: ErrorFields) => boolean; key: string }[] = [
  { match: (e) => e.hint === 'trial_event_limit_reached', key: 'trials.errors.limitReached' },
  { match: (e) => e.hint === 'trial_event_closed', key: 'trials.errors.eventClosed' },
  { match: (e) => e.hint === 'trial_invite_invalid', key: 'errors.reasons.trialInviteInvalid' },
  { match: (e) => e.hint === 'shop_out_of_stock', key: 'errors.reasons.shopOutOfStock' },
  { match: (e) => e.hint === 'shop_order_locked', key: 'errors.reasons.shopOrderLocked' },
  { match: (e) => e.hint === 'shop_order_cancelled', key: 'errors.reasons.shopOrderCancelled' },
  { match: (e) => e.hint === 'shop_round_closed', key: 'errors.reasons.shopRoundClosed' },
  { match: (e) => e.hint === 'shop_field_invalid', key: 'errors.reasons.shopFieldInvalid' },
  { match: (e) => e.message.includes('announcements are off'), key: 'errors.reasons.announcementsOff' },
  { match: (e) => e.message.includes('not a member of every group'), key: 'errors.reasons.notMemberOfEveryGroup' },
  {
    match: (e) => /not a member of the|membership in group required|not in group/.test(e.message),
    key: 'errors.reasons.notGroupMember',
  },
  { match: (e) => e.message.includes('not group admin'), key: 'errors.reasons.notGroupAdmin' },
  { match: (e) => e.message.includes('event closed'), key: 'errors.reasons.eventClosed' },
  { match: (e) => e.message.includes('Maximum points per day'), key: 'errors.reasons.challengeDayLimit' },
  { match: (e) => e.message.includes('Maximum points per week'), key: 'errors.reasons.challengeWeekLimit' },
  { match: (e) => e.message.includes('challenge is automated'), key: 'errors.reasons.challengeAutomated' },
  { match: (e) => /Benutzer muss selbst i[nm] Match vorkommen/.test(e.message), key: 'errors.reasons.notInMatch' },
  { match: (e) => /(count|amount) must be > 0/.test(e.message), key: 'errors.reasons.mustBePositive' },
  { match: (e) => e.code === '23505', key: 'errors.reasons.duplicate' },
  {
    match: (e) => /JWT expired/.test(e.message) || ['PGRST301', 'PGRST303', '28P01'].includes(e.code),
    key: 'errors.reasons.sessionExpired',
  },
  {
    match: (e) => e.code === '42501' || /row-level security|permission denied/.test(e.message),
    key: 'errors.reasons.forbidden',
  },
  { match: (e) => e.code === 'PGRST202' || /schema cache/.test(e.message), key: 'errors.reasons.appOutdated' },
  { match: (e) => NETWORK_FAILURES.some((failure) => failure.test(e.message)), key: 'errors.reasons.offline' },
];

/** A message the user can act on for a known backend error, else the translated fallback. */
export const userErrorMessage = (error: unknown, fallbackKey: string): string => {
  const e = fields(error);
  return t(REASONS.find((reason) => reason.match(e))?.key ?? fallbackKey);
};

/** The reason alone, for messages that already say what failed ("Saving failed: {{error}}"). */
export const errorReason = (error: unknown): string => userErrorMessage(error, 'errors.reasons.unknown');
