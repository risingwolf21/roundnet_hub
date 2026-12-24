import { AppRoutes } from '@/AppRoutes';
import { LoadingScreen } from '@/components/LoadingScreen';
import { getDeviceId } from '@/hooks/useDeviceId';
import { queryClient } from '@/lib/queryClient';
import { supabase } from '@/lib/supabase';
import { useCurrentUser, useCurrentUserGrants } from '@/tanstack/auth';
import { useAppConfig } from '@/tanstack/appConfig';
import { preloadStartupPages } from '@/routes/lazy-components';
import { Session } from '@supabase/supabase-js';
import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import WebPushKeeper from '../push/WebPushKeeper';
import { ApplicationContext } from './ApplicationContext';
import { signOut } from './signOut';

export const AuthGate = () => {
  const deviceId = getDeviceId();

  const [session, setSession] = useState<Session | null>(null);
  const [isAuthRestored, setIsAuthRestored] = useState(false);

  const { data: currentUser = null, isFetching } = useCurrentUser(session);

  // Start everything a signed-in start needs at once instead of one after the other: grants and tenant settings only
  // need the session's user id, and the layout and home page code and data can download meanwhile.
  const signedInUserId = session?.user.id;
  useCurrentUserGrants(signedInUserId);
  useAppConfig(!!signedInUserId);
  useEffect(() => {
    if (!signedInUserId) return;
    preloadStartupPages();
    // Loaded on demand: importing them here would pull their code into the start bundle.
    import('@/tanstack/events')
      .then((events) => queryClient.prefetchQuery(events.eventsQueryOptions('upcoming')))
      .catch(() => undefined);
    import('@/tanstack/notifications')
      .then((notifications) => queryClient.prefetchQuery(notifications.unreadCountQueryOptions(signedInUserId)))
      .catch(() => undefined);
  }, [signedInUserId]);

  // The saved language of the account wins over what the device remembered.
  const { i18n } = useTranslation();
  useEffect(() => {
    if (currentUser?.language && currentUser.language !== i18n.resolvedLanguage)
      i18n.changeLanguage(currentUser.language);
  }, [currentUser?.language, i18n]);

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
      setIsAuthRestored(true);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setSession(session);
      if (_event === 'SIGNED_OUT') {
        queryClient.clear();
      }
    });

    return () => subscription.unsubscribe();
  }, []);

  const isInitialLoading = !isAuthRestored || (!!session && !currentUser && isFetching);

  if (isInitialLoading) return <LoadingScreen />;

  return (
    <ApplicationContext
      value={{
        user: currentUser,
        signOut,
        deviceId,
      }}
    >
      <React.Suspense fallback={<LoadingScreen />}>
        <WebPushKeeper session={session} vapidPublicKey={import.meta.env.VITE_VAPID_PUBLIC_KEY!}>
          <AppRoutes />
        </WebPushKeeper>
      </React.Suspense>
    </ApplicationContext>
  );
};
