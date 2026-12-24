import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { FeedScope } from './calendar/feedEvents';
import { PreviewCard } from './calendar/PreviewCard';
import { ResetLinkRow } from './calendar/ResetLinkRow';
import { ScopeCard } from './calendar/ScopeCard';
import { SubscribeButtons } from './calendar/SubscribeButtons';

/** Subscribe to the own events in a calendar app: choose which ones, see what that adds, then add the calendar. */
export const CalendarTab = () => {
  const { t } = useTranslation();
  const [scope, setScope] = useState<FeedScope>('attending');
  return (
    <div className="flex flex-col gap-3">
      <ScopeCard scope={scope} onChange={setScope} />
      <PreviewCard scope={scope} />
      <SubscribeButtons scope={scope} />
      <p className="px-1 text-xs text-muted-foreground">{t('profile.calendar.updatesHint')}</p>
      <ResetLinkRow />
    </div>
  );
};
