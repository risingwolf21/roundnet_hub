import { SwipeSheet } from '@/components/SwipeSheet';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import { useGrants } from '@/features/auth/GrantsContext';
import { userErrorMessage } from '@/lib/userError';
import { useUpdateAttendanceMutation } from '@/tanstack/events';
import {
  answerDeadlineExpired,
  answerNotOpenYet,
  eventHasStarted,
  eventInThePast,
  EventsUserView,
} from '@/types/supabaseTypes';
import { ChevronRight, TriangleAlert } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { toast } from 'sonner';
import { RequiredItemsSummary, RequiredItemStatus } from '../requiredItems';
import { itemIcon } from '@/features/keys/itemIcons';
import { InfoRow } from './InfoRow';

const STATUS_VARIANT: Record<RequiredItemStatus, 'success' | 'error' | 'secondary' | 'warning'> = {
  coming: 'success',
  declined: 'error',
  open: 'secondary',
  unassigned: 'warning',
};

/** Every needed item with its holder and their answer, opened from the row or the "missing" box. */
const RequiredItemsSheet = ({
  summary,
  open,
  onClose,
}: {
  summary: RequiredItemsSummary;
  open: boolean;
  onClose: () => void;
}) => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  return (
    <SwipeSheet
      open={open}
      onClose={onClose}
      title={t('events.information.requiredItems.sheetTitle')}
      description={t('events.information.requiredItems.sheetHint')}
    >
      <ul className="flex flex-col divide-y">
        {summary.items.map(({ item, status }) => (
          <li key={item.id} className="flex items-center gap-3 py-2.5">
            <span className="size-2.5 shrink-0 rounded-sm" style={{ backgroundColor: item.color }} aria-hidden="true" />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-semibold">{item.name}</span>
              <span className="block truncate text-xs text-muted-foreground">
                {item.full_current_holder?.name ?? t('keys.screen.noHolder')}
              </span>
            </span>
            <Badge variant={STATUS_VARIANT[status]}>{t(`events.information.requiredItems.status.${status}`)}</Badge>
          </li>
        ))}
      </ul>
      <Button
        variant="outline"
        onClick={() => {
          onClose();
          navigate('/keys');
        }}
      >
        {t('events.information.requiredItems.allItems')}
      </Button>
    </SwipeSheet>
  );
};

/**
 * Needed items on the event page: a short row when a holder comes (tap for details), otherwise a warning box.
 * A holder who hasn't said yes gets a button to attend right there.
 */
export const RequiredItems = ({ event, summary }: { event: EventsUserView; summary: RequiredItemsSummary }) => {
  const { t } = useTranslation();
  const { user } = useGrants();
  const updateAttendance = useUpdateAttendanceMutation();
  const [sheetOpen, setSheetOpen] = useState(false);
  const sheet = <RequiredItemsSheet summary={summary} open={sheetOpen} onClose={() => setSheetOpen(false)} />;

  const title =
    summary.items.length === 1
      ? summary.items[0].item.name
      : t('events.information.requiredItems.count', { count: summary.items.length });

  if (summary.coming) {
    const holder = summary.coming.full_current_holder;
    return (
      <>
        <button
          type="button"
          onClick={() => setSheetOpen(true)}
          className="rounded-lg text-left outline-none transition-opacity focus-visible:ring-[3px] focus-visible:ring-ring/50 active:opacity-70"
        >
          <InfoRow
            icon={itemIcon(summary.coming.icon)}
            title={title}
            subtitle={
              <span className="text-success">
                {holder?.id === user.id
                  ? t('events.information.requiredItems.youBring', { item: summary.coming.name })
                  : t('events.information.requiredItems.coming', { name: holder?.name ?? '' })}
              </span>
            }
            action={<ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />}
          />
        </button>
        {sheet}
      </>
    );
  }

  // A finished or cancelled event needs no warning anymore.
  if (event.isCancelled || eventInThePast(event)) return null;
  const canAttend =
    !!summary.mine &&
    !event.isCancelled &&
    !eventHasStarted(event) &&
    !answerNotOpenYet(event) &&
    !answerDeadlineExpired(event);
  const pending = updateAttendance.isPending && !updateAttendance.isPaused;
  return (
    <>
      <Alert variant="warning">
        <TriangleAlert />
        <AlertTitle>
          {summary.mine
            ? t('events.information.requiredItems.youHave', { item: summary.mine.name })
            : t('events.information.requiredItems.missingTitle')}
        </AlertTitle>
        <AlertDescription>
          <p>
            {summary.waitingHolders.length > 0
              ? t('events.information.requiredItems.waiting', { names: summary.waitingHolders.join(', ') })
              : t('events.information.requiredItems.nobody')}
          </p>
          <div className="flex flex-wrap gap-2 pt-1">
            {canAttend && (
              <Button
                size="sm"
                disabled={pending}
                onClick={() =>
                  updateAttendance.mutate(
                    { user, event, newState: 'Attending' },
                    {
                      onError: (error) =>
                        toast.error(userErrorMessage(error, 'events.information.attendanceUpdateError')),
                    }
                  )
                }
              >
                {pending && <Spinner />}
                {t('events.information.requiredItems.attendAndBring')}
              </Button>
            )}
            <Button size="sm" variant="outline" onClick={() => setSheetOpen(true)}>
              {t('events.information.requiredItems.details')}
            </Button>
          </div>
        </AlertDescription>
      </Alert>
      {sheet}
    </>
  );
};
