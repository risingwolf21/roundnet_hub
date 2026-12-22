import { AppBar } from '@/components/ui/appbar';
import { Button } from '@/components/ui/button';
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty';
import { useGrants } from '@/features/auth/GrantsContext';
import { useIsWide } from '@/hooks/use-mobile';
import { useEventAccessInfo } from '@/tanstack/events';
import { useJoinGroup } from '@/tanstack/groups';
import { captureException } from '@sentry/react';
import { CalendarDays, Clock, Hourglass, UserPlus, UsersRound } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { toast } from 'sonner';
import { EventInformationError, EventInformationSkeleton } from '.';
import { eventDateTimeLabels } from './eventDateTime';

type AccessInfo = NonNullable<ReturnType<typeof useEventAccessInfo>['data']>;

/**
 * Shown when an event exists but the user may not see it (no Trainings group, or not in the
 * event's group): which group to join, with a join or request button.
 */
export const EventNoAccess = ({ eventId }: { eventId?: string }) => {
  const { data: info, isLoading } = useEventAccessInfo(eventId);

  if (isLoading) return <EventInformationSkeleton />;
  // Unknown or deleted event, or already in the group (then something else hides it).
  if (!info || (info.my_role !== null && info.my_role !== 'joinRequested')) return <EventInformationError />;
  return <NoAccessContent info={info} />;
};

const NoAccessContent = ({ info }: { info: AccessInfo }) => {
  const { t, i18n } = useTranslation();
  const isWide = useIsWide();
  const navigate = useNavigate();
  const { user, refetchUserGrants } = useGrants();
  const joinGroup = useJoinGroup(info.group_id, user, info.can_join_directly ? 'user' : 'joinRequested');

  const when = eventDateTimeLabels(
    new Date(info.starting_date_time),
    new Date(info.end_date_time),
    i18n.resolvedLanguage,
    t
  );
  const requested = info.my_role === 'joinRequested';

  const join = () =>
    joinGroup
      .mutateAsync()
      // A direct join gives access: the new grants and the refetched event open the event page.
      .then(() => refetchUserGrants())
      .catch((e) => {
        captureException(e);
        toast.error(t('groups.joinError'));
      });

  return (
    <div className="flex flex-col h-full w-full bg-background text-foreground overscroll-none min-h-0">
      <div className="shrink-0 bg-background relative z-10">
        <AppBar
          className="!border-b !shadow-sm"
          title={t('events.information.title')}
          primaryAction={isWide ? null : 'back'}
          navigateBackPath="/"
          user={user}
        />
      </div>

      <main className="flex-1 relative flex flex-col min-h-0 overflow-y-auto">
        <Empty>
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <UsersRound />
            </EmptyMedia>
            <EmptyTitle>{t('events.noAccess.title', { group: info.group_name })}</EmptyTitle>
            <EmptyDescription>{t('events.noAccess.description')}</EmptyDescription>
          </EmptyHeader>

          <EmptyContent>
            <div className="w-full rounded-xl border bg-card p-4 text-left space-y-1.5">
              <p className="font-semibold">{info.event_title}</p>
              <p className="flex items-center gap-2 text-sm text-muted-foreground">
                <CalendarDays className="size-4" /> {when.weekday}, {when.date}
              </p>
              <p className="flex items-center gap-2 text-sm text-muted-foreground">
                <Clock className="size-4" /> {when.time}
              </p>
              <p className="flex items-center gap-2 text-sm text-muted-foreground">
                <UsersRound className="size-4" /> {info.group_name}
              </p>
            </div>

            {requested ? (
              <>
                <Button className="w-full" disabled>
                  <Hourglass className="size-4" />
                  {t('events.noAccess.requested')}
                </Button>
                <p className="text-sm text-muted-foreground">{t('events.noAccess.requestedHint')}</p>
              </>
            ) : info.findable ? (
              <Button className="w-full" disabled={joinGroup.isPending} onClick={join}>
                <UserPlus className="size-4" />
                {joinGroup.isPending
                  ? t('groups.joining')
                  : info.can_join_directly
                    ? t('events.noAccess.join')
                    : t('events.noAccess.request')}
              </Button>
            ) : (
              <p className="text-sm text-muted-foreground">{t('events.noAccess.askAdmin')}</p>
            )}

            {info.findable && (
              <Button variant="link" size="sm" onClick={() => navigate(`/groups/${info.group_id}`)}>
                {t('events.noAccess.viewGroup')}
              </Button>
            )}
          </EmptyContent>
        </Empty>
      </main>
    </div>
  );
};
