import { NETWORK_FAILURES } from '@/lib/sentryEvent';
import { t } from 'i18next';

type ErrorFields = { message: string; code: string; hint: string };

const fields = (error: unknown): ErrorFields => {
  const e = (typeof error === 'object' && error !== null ? error : {}) as Record<string, unknown>;
  const text = (value: unknown) => (typeof value === 'string' ? value : '');
  return { message: text(e.message), code: text(e.code), hint: text(e.hint) };
};

// Supabase answers a passkey that was removed from the account with "verification failed", not only with "not found".
const UNKNOWN_PASSKEY_CODES = ['webauthn_credential_not_found', 'webauthn_verification_failed'];

/** The device still offers a passkey the account no longer has. */
export const isUnknownPasskey = (error: unknown) => UNKNOWN_PASSKEY_CODES.includes(fields(error).code);

// Reasons the backend gives on purpose (raise exception in the database, RLS, PostgREST codes), most specific first.
// Only our own texts reach the user; the raw message stays in Sentry.
const REASONS: { match: (e: ErrorFields) => boolean; key: string }[] = [
  { match: (error) => error.hint === 'trial_event_limit_reached', key: 'trials.errors.limitReached' },
  { match: (error) => error.hint === 'trial_event_closed', key: 'trials.errors.eventClosed' },
  { match: (error) => error.hint === 'trial_invite_invalid', key: 'errors.reasons.trialInviteInvalid' },
  { match: (error) => error.hint === 'shop_out_of_stock', key: 'errors.reasons.shopOutOfStock' },
  { match: (error) => error.hint === 'shop_order_locked', key: 'errors.reasons.shopOrderLocked' },
  { match: (error) => error.hint === 'shop_order_cancelled', key: 'errors.reasons.shopOrderCancelled' },
  { match: (error) => error.hint === 'shop_round_closed', key: 'errors.reasons.shopRoundClosed' },
  { match: (error) => error.hint === 'shop_field_invalid', key: 'errors.reasons.shopFieldInvalid' },
  { match: (error) => error.message.includes('announcements are off'), key: 'errors.reasons.announcementsOff' },
  {
    match: (error) => error.message.includes('not a member of every group'),
    key: 'errors.reasons.notMemberOfEveryGroup',
  },
  {
    match: (error) => /not a member of the|membership in group required|not in group/.test(error.message),
    key: 'errors.reasons.notGroupMember',
  },
  { match: (error) => error.message.includes('not group admin'), key: 'errors.reasons.notGroupAdmin' },
  { match: (error) => error.message.includes('event closed'), key: 'errors.reasons.eventClosed' },
  { match: (error) => error.message.includes('Maximum points per day'), key: 'errors.reasons.challengeDayLimit' },
  { match: (error) => error.message.includes('Maximum points per week'), key: 'errors.reasons.challengeWeekLimit' },
  { match: (error) => error.message.includes('challenge is automated'), key: 'errors.reasons.challengeAutomated' },
  {
    match: (error) => /Benutzer muss selbst i[nm] Match vorkommen/.test(error.message),
    key: 'errors.reasons.notInMatch',
  },
  { match: (error) => /(count|amount) must be > 0/.test(error.message), key: 'errors.reasons.mustBePositive' },
  { match: (error) => UNKNOWN_PASSKEY_CODES.includes(error.code), key: 'errors.reasons.passkeyUnknown' },
  {
    match: (error) => ['webauthn_credential_exists', 'ERROR_AUTHENTICATOR_PREVIOUSLY_REGISTERED'].includes(error.code),
    key: 'errors.reasons.passkeyExists',
  },
  { match: (error) => error.code === 'too_many_passkeys', key: 'errors.reasons.tooManyPasskeys' },
  { match: (error) => error.code === '23505', key: 'errors.reasons.duplicate' },
  {
    match: (error) => /JWT expired/.test(error.message) || ['PGRST301', 'PGRST303', '28P01'].includes(error.code),
    key: 'errors.reasons.sessionExpired',
  },
  {
    match: (error) => error.code === '42501' || /row-level security|permission denied/.test(error.message),
    key: 'errors.reasons.forbidden',
  },
  {
    match: (error) => error.code === 'PGRST202' || /schema cache/.test(error.message),
    key: 'errors.reasons.appOutdated',
  },
  { match: (error) => NETWORK_FAILURES.some((failure) => failure.test(error.message)), key: 'errors.reasons.offline' },
];

/** A message the user can act on for a known backend error, else the translated fallback. */
export const userErrorMessage = (error: unknown, fallbackKey: string): string => {
  const e = fields(error);
  return t(REASONS.find((reason) => reason.match(e))?.key ?? fallbackKey);
};

/** The reason alone, for messages that already say what failed ("Saving failed: {{error}}"). */
export const errorReason = (error: unknown): string => userErrorMessage(error, 'errors.reasons.unknown');
