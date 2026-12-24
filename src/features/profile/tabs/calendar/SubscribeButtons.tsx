import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { useCalendarFeedToken } from '@/tanstack/user';
import { iOS } from '@/utils';
import { CalendarPlus, Copy } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import type { FeedScope } from './feedEvents';
import { LoadError } from './LoadError';

// webcal:// links only open in Apple Calendar (iPhone, iPad, Mac); elsewhere they do nothing.
const isAppleDevice = iOS || (typeof navigator !== 'undefined' && /Macintosh/.test(navigator.userAgent));

const FEED_FILES: Record<FeedScope, string> = { attending: 'calendar.ics', all: 'all.ics' };

const feedUrlFor = (token: string, scope: FeedScope) =>
  `webcal://${import.meta.env.VITE_SUPABASE_PROJECT_ID}.functions.supabase.co/ical/${token}/${FEED_FILES[scope]}`;

/** Adds the chosen events to a calendar app. Apple devices get Apple Calendar first, the others side by side below. */
export const SubscribeButtons = ({ scope }: { scope: FeedScope }) => {
  const { t } = useTranslation();
  const { data: token, isError, refetch } = useCalendarFeedToken();

  if (isError) return <LoadError title={t('profile.calendar.loadError')} onRetry={refetch} />;

  // The buttons stay disabled until the user's secret link is loaded.
  const feedUrl = token ? feedUrlFor(token, scope) : null;
  return (
    <div className={cn('grid gap-2', isAppleDevice && 'grid-cols-2')}>
      {isAppleDevice && (
        <Button className="col-span-2 h-11" disabled={!feedUrl} onClick={() => openApple(feedUrl!)}>
          <CalendarPlus />
          {t('profile.calendar.apple')}
        </Button>
      )}
      <Button
        variant={isAppleDevice ? 'outline' : 'default'}
        className="h-11"
        aria-label={t('profile.calendar.google')}
        disabled={!feedUrl}
        onClick={() => openGoogle(feedUrl!)}
      >
        <CalendarPlus />
        {isAppleDevice ? 'Google' : t('profile.calendar.google')}
      </Button>
      <CopyButton feedUrl={feedUrl} />
    </div>
  );
};

const CopyButton = ({ feedUrl }: { feedUrl: string | null }) => {
  const { t } = useTranslation();

  const copyLink = async () => {
    if (!feedUrl) return;
    try {
      await navigator.clipboard.writeText(feedUrl.replace(/^webcal:/, 'https:'));
      toast.success(t('profile.calendar.copied'));
    } catch {
      toast.error(t('profile.calendar.copyFailed'));
    }
  };

  return (
    <Button variant={'outline'} className="h-11" disabled={!feedUrl} onClick={copyLink}>
      <Copy />
      {t('profile.calendar.copy')}
    </Button>
  );
};

const openApple = (feedUrl: string) => {
  window.location.href = feedUrl;
};

// Google Calendar can only add a subscription on calendar.google.com; it then syncs to the Google Calendar app.
const openGoogle = (feedUrl: string) => {
  const newWindow = window.open(
    `https://calendar.google.com/calendar/r?cid=${encodeURIComponent(feedUrl)}`,
    '_blank',
    'noopener,noreferrer'
  );
  if (newWindow) newWindow.opener = null;
};
