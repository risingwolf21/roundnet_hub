import { ABORTED_REQUESTS, NETWORK_FAILURES, prepareEvent } from '@/lib/sentryEvent';
import { supabase } from '@/lib/supabase';
import * as Sentry from '@sentry/react';
import { EventHint } from '@sentry/react';
import { supabaseIntegration } from '@supabase/sentry-js-integration';
import React from 'react';
import {
  createBrowserRouter,
  createRoutesFromChildren,
  matchRoutes,
  useLocation,
  useNavigationType,
} from 'react-router';

export const sendMetricsToSentry = (name: string, value: number) => {
  Sentry.metrics.count(name, value);
};

// Only what the Supabase integration uses: passing the whole Sentry namespace bundles Replay and Feedback (~90 KB gzip).
const supabaseSentry = {
  startInactiveSpan: Sentry.startInactiveSpan,
  captureException: Sentry.captureException,
  addBreadcrumb: Sentry.addBreadcrumb,
  SEMANTIC_ATTRIBUTE_SENTRY_ORIGIN: Sentry.SEMANTIC_ATTRIBUTE_SENTRY_ORIGIN,
  SEMANTIC_ATTRIBUTE_SENTRY_OP: Sentry.SEMANTIC_ATTRIBUTE_SENTRY_OP,
};

Sentry.init({
  dsn: 'https://a06f63fae5ab4ce4ac291d0d6fb4e989@o4505379650666496.ingest.us.sentry.io/4505379651649536',
  sendDefaultPii: true,
  // Off in development and for any build opened on this machine (e.g. `vite preview` of a tenant build): those are
  // test errors, and Sentry would reject them anyway because localhost is not an allowed origin.
  enabled:
    import.meta.env.VITE_ENV !== 'development' &&
    !['localhost', '127.0.0.1', '[::1]'].includes(window.location.hostname),
  environment: import.meta.env.VITE_WEBSITE_NAME + '-' + import.meta.env.VITE_ENV,
  release: import.meta.env.VITE_APP_VERSION,
  // The release is the npm version, bumped by the Production workflow on every deploy; the commit tag names the exact build.
  initialScope: { tags: { commit: import.meta.env.VITE_GIT_COMMIT } },
  enableLogs: true,
  integrations: [
    Sentry.reactRouterV7BrowserTracingIntegration({
      useEffect: React.useEffect,
      useLocation,
      useNavigationType,
      createRoutesFromChildren,
      matchRoutes,
    }),
    supabaseIntegration(supabase, supabaseSentry, {
      tracing: true,
      breadcrumbs: true,
      errors: true,
    }),
    Sentry.consoleLoggingIntegration({ levels: ['log', 'error', 'warn'] }),
    // Keeps extra properties of Error objects (e.g. code, details and hint of a PostgrestError), which are dropped by default.
    Sentry.extraErrorDataIntegration(),
    Sentry.eventFiltersIntegration({
      ignoreErrors: [
        ...NETWORK_FAILURES,
        /Script .*service-worker\.js load failed/,
        /Invalid login credentials/,
        /Maximum points per (week|day) already reached/,
        ...ABORTED_REQUESTS,
      ],
    }),
  ],
  // One in ten page loads is traced: plenty for ~130 players, and the other loads skip the tracing work and uploads.
  tracesSampleRate: 0.1,
  tracePropagationTargets: [
    'https://roundnet-karlsruhe.web.app',
    'https://staging-roundnet-karlsruhe.web.app',
    'https://munich-roundnet.web.app',
  ],
  beforeSend: (event: Sentry.ErrorEvent, hint: EventHint) => {
    if (!prepareEvent(event, hint)) return null;
    // check if the originalException is your object and add the data as extras to the Sentry Event
    if (
      typeof hint.originalException === 'object' &&
      hint.originalException != null &&
      'key' in hint.originalException
    ) {
      event.extra = {
        ...event.extra,
        ...hint.originalException,
      };
    }
    return event;
  },
});

export const sentryCreateBrowserRouter = Sentry.wrapCreateBrowserRouterV7(createBrowserRouter);
