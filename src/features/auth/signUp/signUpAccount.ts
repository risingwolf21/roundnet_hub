import { isValidRgId, normalizeRgId } from '@/lib/rgId';
import type { StartLevel } from '@/lib/startLevels';
import { supabase } from '@/lib/supabase';
import { captureException } from '@sentry/react';
import type { AuthError, Session } from '@supabase/supabase-js';
import i18n from 'i18next';

export type SignUpValues = {
  email: string;
  password: string;
  repeatPassword: string;
  name: string;
  surname: string;
  rgId: string;
  startLevel: StartLevel | null;
};

const EMAIL = /\S+@\S+\.\S+/;
const MIN_PASSWORD_LENGTH = 6; // Supabase's own minimum

/** The translation key of the first thing that is wrong, or null when the form can be sent. */
export function signUpProblem(values: SignUpValues) {
  if (values.password !== values.repeatPassword) return 'profile.password.mismatch';
  if (!EMAIL.test(values.email)) return 'auth.signup.invalidEmail';
  if (values.password.length < MIN_PASSWORD_LENGTH) return 'auth.signup.passwordTooShort';
  if (!values.name) return 'auth.signup.nameRequired';
  if (!values.surname) return 'auth.signup.surnameRequired';
  if (!isValidRgId(normalizeRgId(values.rgId))) return 'profile.playerzone.invalidRgId';
  return null;
}

type SignUpResult =
  | { outcome: 'created'; session: Session | null }
  | { outcome: 'alreadyRegistered' }
  | { outcome: 'failed'; message?: string };

export async function signUpAccount(values: SignUpValues): Promise<SignUpResult> {
  const { email, password, name, surname, startLevel } = values;
  const rgId = normalizeRgId(values.rgId);

  const { error, data } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: {
        name: name + ' ' + surname,
        displayName: name,
        email,
        role: 'user',
        language: i18n.resolvedLanguage,
        ...(rgId && { rg_id: rgId }),
        // Only counts without an RG index: the Hub index starts from this RG division.
        ...(!rgId && startLevel && { start_level: startLevel }),
      },
    },
  });

  // With e-mail confirmation on, Supabase answers an existing address with a user without
  // identities instead of an error (so addresses can't be probed); nothing is created then.
  const isKnownAddress = !error && data.user?.identities?.length === 0;
  if (error?.code === 'user_already_exists' || isKnownAddress) return { outcome: 'alreadyRegistered' };

  if (error || !data?.user) {
    reportFailedSignUp(values, error);
    return { outcome: 'failed', message: error?.message };
  }
  return { outcome: 'created', session: data.session };
}

function reportFailedSignUp({ name, email }: SignUpValues, error: AuthError | null) {
  captureException(new Error('Could not sign up user.'), (scope) => {
    scope.clear();
    scope.setTag('error_code', error?.code ?? 'no_user');
    scope.setExtra('displayName', name);
    scope.setExtra('email', email);
    scope.setExtra('error', error && { code: error.code, status: error.status, message: error.message });
    return scope;
  });
}
