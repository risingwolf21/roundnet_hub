import { SegmentedControl } from '@/components/list/ListParts';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { FormSection } from '@/features/events/dialogs/EventFormParts';
import { useCalendarFeedToken } from '@/tanstack/user';
import { iOS } from '@/utils';
import { CalendarSync, Copy } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';

// webcal:// links only open in Apple Calendar (iPhone, iPad, Mac); elsewhere they do nothing.
const isAppleDevice = iOS || (typeof navigator !== 'undefined' && /Macintosh/.test(navigator.userAgent));

// Which events the subscription holds; each choice is its own feed file, so it is picked before subscribing.
type Scope = 'attending' | 'all';
const FEED_FILES: Record<Scope, string> = { attending: 'calendar.ics', all: 'all.ics' };

const feedUrlFor = (token: string, scope: Scope) =>
  `webcal://${import.meta.env.VITE_SUPABASE_PROJECT_ID}.functions.supabase.co/ical/${token}/${FEED_FILES[scope]}`;

/** Adds the user's events to the calendar app of their phone or computer. */
export const SubscribeCard = () => {
  const { t } = useTranslation();
  const { data: token, isError, refetch } = useCalendarFeedToken();
  const [scope, setScope] = useState<Scope>('attending');
  return (
    <FormSection icon={CalendarSync} title={t('profile.calendar.subscribeTitle')}>
      <p className="-mt-2 text-xs text-muted-foreground">{t('profile.calendar.description')}</p>
      {isError ? (
        <Alert variant={'warning'}>
          <AlertTitle>{t('profile.calendar.loadError')}</AlertTitle>
          <AlertDescription>
            <Button variant={'outline'} size={'sm'} onClick={() => refetch()}>
              {t('profile.calendar.retry')}
            </Button>
          </AlertDescription>
        </Alert>
      ) : (
        <div className="flex flex-col gap-2">
          <SegmentedControl
            value={scope}
            onChange={setScope}
            ariaLabel={t('profile.calendar.scopeLabel')}
            options={[
              { value: 'attending', label: t('profile.calendar.scopeAttending') },
              { value: 'all', label: t('profile.calendar.scopeAll') },
            ]}
          />
          <p className="text-xs text-muted-foreground">
            {t(scope === 'all' ? 'profile.calendar.scopeAllHint' : 'profile.calendar.scopeAttendingHint')}
          </p>
          <SubscribeButtons feedUrl={token ? feedUrlFor(token, scope) : null} />
          <p className="text-xs text-muted-foreground">{t('profile.calendar.copyHint')}</p>
        </div>
      )}
    </FormSection>
  );
};

/** Disabled until the user's secret link is loaded. */
const SubscribeButtons = ({ feedUrl }: { feedUrl: string | null }) => {
  const { t } = useTranslation();

  const openApple = () => {
    if (feedUrl) window.location.href = feedUrl;
  };

  // Google Calendar can only add a subscription on calendar.google.com; it then syncs to the Google Calendar app.
  const openGoogle = () => {
    if (!feedUrl) return;
    const newWindow = window.open(
      `https://calendar.google.com/calendar/r?cid=${encodeURIComponent(feedUrl)}`,
      '_blank',
      'noopener,noreferrer'
    );
    if (newWindow) newWindow.opener = null;
  };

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
    <>
      {isAppleDevice && (
        <Button className="w-full" disabled={!feedUrl} onClick={openApple}>
          <CalendarSync />
          {t('profile.calendar.apple')}
        </Button>
      )}
      <Button
        variant={isAppleDevice ? 'outline' : 'default'}
        className="w-full"
        disabled={!feedUrl}
        onClick={openGoogle}
      >
        <CalendarSync />
        {t('profile.calendar.google')}
      </Button>
      <Button variant={'outline'} className="w-full" disabled={!feedUrl} onClick={copyLink}>
        <Copy />
        {t('profile.calendar.copy')}
      </Button>
    </>
  );
};
