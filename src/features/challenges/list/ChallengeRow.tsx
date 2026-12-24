import { Badge } from '@/components/ui/badge';
import { Item, ItemContent, ItemDescription, ItemTitle } from '@/components/ui/item';
import { visibleColor } from '@/features/groups/groupColor';
import { cn } from '@/lib/utils';
import type { ChallengeWithGroup } from '@/repository/ChallengeRepository';
import { format } from 'date-fns';
import { CalendarClock, Infinity as InfinityIcon, Target, Zap } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { DAYS_TO_WARN, runtimeOf } from '../challengeRuntime';

/** A challenge that runs or will start. */
export const ChallengeRow = ({
  challenge,
  selected,
  onClick,
}: {
  challenge: ChallengeWithGroup;
  selected: boolean;
  onClick: () => void;
}) => {
  const { t } = useTranslation();
  const group = challenge.fullGroup;
  return (
    <Item
      variant="outline"
      aria-current={selected || undefined}
      className={cn(selected && 'bg-primary/5 ring-1 ring-primary/40')}
      onClick={onClick}
    >
      <ItemContent>
        <ItemTitle>{challenge.name}</ItemTitle>
        {challenge.description && <ItemDescription className="line-clamp-2">{challenge.description}</ItemDescription>}
        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
          {group && (
            <span className="flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
              <span className="size-2 shrink-0 rounded-full" style={{ backgroundColor: visibleColor(group.color) }} />
              <span className="truncate">{group.name}</span>
            </span>
          )}
          <RuntimeBadge challenge={challenge} />
          {challenge.max_points_per_day !== null && challenge.max_points_per_day > 0 && (
            <Badge variant="outline">
              <Target />
              {t('challenge.list.maxPerDay', { count: challenge.max_points_per_day })}
            </Badge>
          )}
          {challenge.automated && (
            <Badge variant="outline">
              <Zap />
              {t('challenge.list.automated')}
            </Badge>
          )}
        </div>
      </ItemContent>
    </Item>
  );
};

const RuntimeBadge = ({ challenge }: { challenge: ChallengeWithGroup }) => {
  const { t } = useTranslation();
  const runtime = runtimeOf(challenge, new Date());
  if (runtime.phase === 'upcoming') {
    return (
      <Badge variant="info">
        <CalendarClock />
        {t('challenge.list.startsOn', { date: format(runtime.startsAt, 'dd.MM.yyyy') })}
      </Badge>
    );
  }
  if (runtime.phase === 'open-ended') {
    return (
      <Badge variant="secondary">
        <InfinityIcon />
        {t('challenge.list.ongoing')}
      </Badge>
    );
  }
  const { daysLeft } = runtime;
  return (
    <Badge variant={daysLeft <= DAYS_TO_WARN ? 'warning' : 'secondary'}>
      <CalendarClock />
      {daysLeft <= 0 ? t('challenge.list.endsToday') : t('challenge.list.endsInDays', { count: daysLeft })}
    </Badge>
  );
};
