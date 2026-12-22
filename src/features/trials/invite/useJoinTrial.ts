import { useApplication } from '@/features/auth/ApplicationContext';
import { useRedeemTrialInvite, useSignInAsGuest } from '@/tanstack/trials';
import { captureException } from '@sentry/react';
import { useCallback, useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { clearPendingName, readPendingName, savePendingName } from './pendingName';

/**
 * Joins the group of a trial invite. People with an account join right away. Guests are signed in first; that
 * restarts the page, which then joins on its own with the name they typed. Used by the page itself, not by a
 * part of it, because the join must finish even if the invite changes meanwhile.
 */
export function useJoinTrial(token: string) {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const { user } = useApplication();
  const signIn = useSignInAsGuest();
  const redeem = useRedeemTrialInvite();
  const joinedAsGuest = useRef(false);

  const join = useCallback(
    (guestName?: string) =>
      redeem.mutate(
        { token, name: guestName },
        {
          onSuccess: () => {
            clearPendingName();
            navigate('/home', { replace: true });
          },
          onError: handleError,
        }
      ),
    [redeem, token, navigate]
  );

  // Back after signing in as a guest.
  useEffect(() => {
    if (!user || joinedAsGuest.current) return;
    const guestName = readPendingName(token);
    if (guestName === null) return;
    joinedAsGuest.current = true;
    join(guestName);
  }, [user, token, join]);

  const joinAsGuest = (name: string) => {
    savePendingName(token, name);
    signIn.mutate({ name, language: i18n.resolvedLanguage ?? 'de' }, { onError: handleError });
  };

  const errorText = () => {
    if (redeem.isError) return t('trials.invite.joinFailed');
    if (signIn.isError) return t('trials.invite.signInFailed');
    return null;
  };

  return {
    join: () => join(),
    joinAsGuest,
    busy: signIn.isPending || redeem.isPending || (!!user && readPendingName(token) !== null),
    error: errorText(),
  };
}

const handleError = (error: unknown) => {
  clearPendingName();
  captureException(error);
};

export type JoinTrialState = ReturnType<typeof useJoinTrial>;
