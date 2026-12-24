import { groupSideBar } from '@/components/list/ListParts';
import { Badge } from '@/components/ui/badge';
import { visibleColor } from '@/features/groups/groupColor';
import { cn } from '@/lib/utils';
import { useGroup } from '@/tanstack/groups';
import type { ChallengePointsView } from '@/types/supabaseTypes';
import { Infinity as InfinityIcon, Zap } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { ChallengePodium } from '../ChallengeLeaderboard';
import { DAYS_TO_WARN, hasEnded, runtimeOf } from '../challengeRuntime';

/** What the challenge is about, how long it runs, and the winners once it has ended. */
export const SummaryCard = ({
  challenge,
  now,
  leaderboard,
}: {
  challenge: Challenge;
  now: Date;
  leaderboard: ChallengePointsView[];
}) => {
  const { t } = useTranslation();
  const { data: group } = useGroup(challenge.group);
  const sideBar = groupSideBar(group?.color);
  return (
    <section
      className={cn('flex flex-col gap-3 rounded-xl border bg-card p-4', sideBar.className)}
      style={sideBar.style}
    >
      {group && (
        <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <span className="size-2 shrink-0 rounded-full" style={{ backgroundColor: visibleColor(group.color) }} />
          {group.name}
        </span>
      )}
      <p className="text-sm text-muted-foreground">{challenge.description || t('challenge.noDescription')}</p>
      <div className="flex flex-wrap items-center gap-1.5">
        <RuntimeBadge challenge={challenge} now={now} />
        {!!challenge.max_points_per_week && (
          <Badge variant="outline">{t('challenge.info.maxPerWeek', { count: challenge.max_points_per_week })}</Badge>
        )}
        {challenge.automated && (
          <Badge variant="outline">
            <Zap />
            {t('challenge.list.automated')}
          </Badge>
        )}
      </div>
      {challenge.automated && <p className="text-xs text-muted-foreground">{t('challenge.automatedChallenge')}</p>}
      {hasEnded(challenge, now) && <ChallengePodium challenge_points={leaderboard} />}
    </section>
  );
};

const RuntimeBadge = ({ challenge, now }: { challenge: Challenge; now: Date }) => {
  const { t, i18n } = useTranslation();
  const dateFormat = new Intl.DateTimeFormat(i18n.resolvedLanguage, { dateStyle: 'medium' });

  if (hasEnded(challenge, now)) {
    const date = dateFormat.format(new Date(challenge.end_date!));
    return <Badge variant="secondary">{t('challenge.list.endedOn', { date })}</Badge>;
  }
  const runtime = runtimeOf(challenge, now);
  if (runtime.phase === 'upcoming') {
    return <Badge variant="info">{t('challenge.list.startsOn', { date: dateFormat.format(runtime.startsAt) })}</Badge>;
  }
  if (runtime.phase === 'open-ended') {
    return (
      <Badge variant="success">
        <InfinityIcon />
        {t('challenge.list.ongoing')}
      </Badge>
    );
  }
  const { daysLeft } = runtime;
  return (
    <Badge variant={daysLeft <= DAYS_TO_WARN ? 'warning' : 'success'}>
      {daysLeft <= 0 ? t('challenge.list.endsToday') : t('challenge.list.endsInDays', { count: daysLeft })}
    </Badge>
  );
};
