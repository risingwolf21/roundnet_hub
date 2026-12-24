import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import { isNetworkFailure } from '@/lib/sentryEvent';
import { userErrorMessage } from '@/lib/userError';
import { PasskeyRepository, supportsPasskeys } from '@/repository/PasskeyRepository';
import { captureException } from '@sentry/react';
import { AuthError } from '@supabase/supabase-js';
import { FingerprintPattern } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

/** The second way to log in, below the password form. AuthGate opens the app once the session exists. */
export const PasskeyLogin = () => {
  const { t } = useTranslation();
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  if (!supportsPasskeys()) return null;

  const signIn = async () => {
    setIsLoading(true);
    setError(null);
    try {
      await PasskeyRepository.signIn();
    } catch (caught) {
      const signInError = caught as AuthError;
      if (isUnknownPasskey(signInError)) {
        setError(t('auth.login.passkeyUnknown'));
      } else {
        setError(userErrorMessage(signInError, 'auth.login.failed'));
        if (!isNetworkFailure(signInError.message)) captureException(signInError);
      }
    }
    setIsLoading(false);
  };

  return (
    <div className="mt-4 flex flex-col gap-4">
      <div className="flex items-center gap-3 text-xs text-muted-foreground before:h-px before:flex-1 before:bg-border after:h-px after:flex-1 after:bg-border">
        {t('auth.login.or')}
      </div>
      <Button type="button" variant="outline" className="w-full" disabled={isLoading} onClick={signIn}>
        {isLoading ? <Spinner /> : <FingerprintPattern />}
        {t('auth.login.withPasskey')}
      </Button>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
};

// The device still offers a passkey that was removed from the account. Supabase answers it with "verification failed",
// not only with "not found".
const isUnknownPasskey = (error: AuthError) =>
  ['webauthn_credential_not_found', 'webauthn_verification_failed'].includes(error.code ?? '');
