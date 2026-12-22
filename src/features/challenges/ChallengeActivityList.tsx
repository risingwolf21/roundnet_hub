import { ChallengeStatWithUser } from '@/types/supabaseTypes';
import { formatDateFromDatabase } from '@/utils';
import { useMemo } from 'react';

import { InfiniteScrollList } from '@/components/InfiniteScrollList';
import { ListSkeleton } from '@/components/list/ListParts';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty';
import { Item, ItemContent, ItemDescription, ItemHeader, ItemTitle } from '@/components/ui/item';
import { Separator } from '@/components/ui/separator';
import { useInfiniteChallengeStats } from '@/tanstack/challenge';
import { format, isSameDay, isToday } from 'date-fns';
import { de, enGB } from 'date-fns/locale';
import groupBy from 'lodash.groupby';
import { Activity as ActivityIcon, BadgeCheck, ChevronDown, ChevronUp } from 'lucide-react';

import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { Button } from '@/components/ui/button';
import { Calendar, CalendarDayButton } from '@/components/ui/calendar';
import { Day, MonthCaption, Nav, Week } from 'react-day-picker';

/** My days with points: this week, or a whole month after a tap on the header. */
export const ChallengeCalendar = ({ user_challenge_stats }: { user_challenge_stats: ChallengeStats[] }) => {
  const { t, i18n } = useTranslation();
  const [isOpen, setIsOpen] = useState(false);
  const [month, setMonth] = useState(() => new Date());

  const activeDates = user_challenge_stats.map((stat) => new Date(stat.created_at));

  const hasEntry = (date: Date) => activeDates.some((activeDate) => isSameDay(activeDate, date));

  return (
    <Item variant={'outline'} className="flex flex-col flex-nowrap shrink-0 gap-0">
      <ItemHeader
        className="flex justify-between w-full pb-2"
        onClick={() => {
          setIsOpen(!isOpen);
          setMonth(new Date());
        }}
      >
        <ItemTitle className="font-semibold">
          {isOpen ? t('challenge.activity.month') : t('challenge.activity.week')}
        </ItemTitle>
        <Button
          variant={'ghost'}
          size={'icon-lg'}
          aria-label={isOpen ? t('challenge.activity.week') : t('challenge.activity.month')}
        >
          {isOpen ? <ChevronUp /> : <ChevronDown />}
        </Button>
      </ItemHeader>
      <Separator />
      <ItemContent className="w-full">
        <Calendar
          mode="single"
          weekStartsOn={1}
          locale={i18n.resolvedLanguage === 'de' ? de : enGB}
          className="p-0 pt-2 w-full"
          month={month}
          onMonthChange={(month) => setMonth(month)}
          components={{
            // eslint-disable-next-line @eslint-react/no-nested-component-definitions
            Nav: ({ ...props }) => {
              if (!isOpen) return <></>;
              return <Nav {...props} />;
            },

            // eslint-disable-next-line @eslint-react/no-nested-component-definitions
            MonthCaption: ({ ...props }) => {
              if (!isOpen) return <></>;
              return <MonthCaption {...props} />;
            },

            // eslint-disable-next-line @eslint-react/no-nested-component-definitions
            Week: ({ children, week, ...props }) => {
              if (!isOpen && !week.days.some((day) => isToday(day.date))) return <></>;

              return (
                <Week week={week} {...props}>
                  {children}
                </Week>
              );
            },

            // eslint-disable-next-line @eslint-react/no-nested-component-definitions
            Day: ({ ...props }) => {
              return <Day {...props} className="h-10 w-full" />;
            },

            // eslint-disable-next-line @eslint-react/no-nested-component-definitions
            DayButton: ({ children, modifiers, day, ...props }) => {
              const isActive = hasEntry(day.date);
              return (
                <CalendarDayButton day={day} modifiers={modifiers} {...props} disabled className="!opacity-100 h-10">
                  {isActive ? <BadgeCheck className="size-8 text-success" /> : children}
                </CalendarDayButton>
              );
            },
          }}
        />
      </ItemContent>
    </Item>
  );
};

type ChallengeActivityListProps = {
  challenge: Challenge;
  user_challenge_stats: ChallengeStats[];
};

/** A calendar with the days on which I entered points, and below what everybody entered, by day. */
export const ChallengeActivityList = ({ challenge, user_challenge_stats }: ChallengeActivityListProps) => (
  <div className="flex flex-col gap-3">
    <ChallengeCalendar user_challenge_stats={user_challenge_stats} />
    <Activity challengeId={challenge.id} />
  </div>
);

const Activity = ({ challengeId }: { challengeId: string }) => {
  const { i18n } = useTranslation();
  const { data, fetchNextPage, isFetchingNextPage, hasNextPage, isLoading } = useInfiniteChallengeStats(challengeId);
  const days = useMemo(
    () => entriesByDay((data?.pages.flatMap((page) => page.data) ?? []) as ChallengeStatWithUser[]),
    [data]
  );
  const dayFormat = new Intl.DateTimeFormat(i18n.resolvedLanguage, { weekday: 'long', day: 'numeric', month: 'long' });

  if (isLoading) return <ListSkeleton rows={3} />;
  if (days.length === 0) return <NoActivity />;
  return (
    <InfiniteScrollList hasNextPage={hasNextPage} isFetchingNextPage={isFetchingNextPage} fetchNextPage={fetchNextPage}>
      {days.map(([day, entries]) => (
        <section key={day} className="flex flex-col gap-2">
          <h3 className="px-2 pt-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            {day ? dayFormat.format(new Date(`${day}T12:00:00`)) : ''}
          </h3>
          {entries.map((entry) => (
            <EntryCard key={entry.id} entry={entry} />
          ))}
        </section>
      ))}
    </InfiniteScrollList>
  );
};

/** Pairs of a day ("2026-12-22") and its entries, newest day first. */
const entriesByDay = (entries: ChallengeStatWithUser[]) => {
  const byDay = groupBy(entries, (entry) => {
    const date = formatDateFromDatabase(entry.created_at);
    return date ? format(date, 'yyyy-MM-dd') : '';
  });
  return Object.entries(byDay).sort(([a], [b]) => b.localeCompare(a));
};

/** Who entered how many points, with their category, comment and picture. */
const EntryCard = ({ entry }: { entry: ChallengeStatWithUser }) => {
  const { fullUser: user, meta } = entry;
  return (
    <Item variant="outline" className="flex-col items-stretch gap-2">
      <div className="flex items-center gap-3">
        <Avatar>
          <AvatarImage src={user.avatarUrl || undefined} alt={user.displayName || undefined} />
          <AvatarFallback>{user.displayName?.[0] ?? 'U'}</AvatarFallback>
        </Avatar>
        <span className="min-w-0 flex-1 truncate font-semibold">{user.displayName || user.name}</span>
        <Badge variant="success">+{entry.count}</Badge>
      </div>
      {(meta?.category || meta?.comment) && (
        <div className="flex flex-col gap-1">
          {meta.category && (
            <div>
              <Badge variant="secondary">{meta.category}</Badge>
            </div>
          )}
          {meta.comment && <ItemDescription className="line-clamp-none">{meta.comment}</ItemDescription>}
        </div>
      )}
      {entry.image_url && (
        <img src={entry.image_url} alt="" loading="lazy" className="max-h-72 w-full rounded-lg object-cover" />
      )}
    </Item>
  );
};

const NoActivity = () => {
  const { t } = useTranslation();
  return (
    <Empty className="mt-4">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <ActivityIcon />
        </EmptyMedia>
        <EmptyTitle>{t('challenge.info.activityEmpty')}</EmptyTitle>
        <EmptyDescription>{t('challenge.info.activityEmptyDescription')}</EmptyDescription>
      </EmptyHeader>
    </Empty>
  );
};
