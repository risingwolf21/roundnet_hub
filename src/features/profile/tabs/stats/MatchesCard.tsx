import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { useDialogs } from '@/contexts/DialogsProvider';
import ReportScore from '@/features/games/ReportScore';
import type { MatchPerson, MatchStats } from '@/repository/GamesRepository';
import { getInitials } from '@/utils';
import { useTranslation } from 'react-i18next';
import { EmptyCard, Headline, StatsCard } from './StatsParts';

/** Win rate and the people behind it, for one year or all years (year null). */
export const MatchesCard = ({ stats, year }: { stats?: MatchStats; year: number | null }) => {
  const { t } = useTranslation();
  if (!stats) return <NoMatches year={year} />;

  const winRate = Math.round((stats.wins / stats.played) * 100);
  return (
    <StatsCard title={t('profile.stats.matches')}>
      <Headline value={`${winRate} %`} label={t('profile.stats.won', { wins: stats.wins, count: stats.played })} />
      {!stats.best_partner && !stats.frequent_opponent && (
        <p className="text-xs text-muted-foreground">{t('profile.stats.peopleHint')}</p>
      )}
      {stats.best_partner && <PersonRow person={stats.best_partner} label={t('profile.stats.bestPartner')} />}
      {stats.frequent_opponent && (
        <PersonRow person={stats.frequent_opponent} label={t('profile.stats.frequentOpponent')} />
      )}
      {stats.toughest_opponent && (
        <PersonRow person={stats.toughest_opponent} label={t('profile.stats.toughestOpponent')} />
      )}
    </StatsCard>
  );
};

const NoMatches = ({ year }: { year: number | null }) => {
  const { t } = useTranslation();
  const dialogs = useDialogs();
  return (
    <EmptyCard
      title={year === null ? t('profile.stats.noMatches') : t('profile.stats.noMatchesIn', { year })}
      hint={t('profile.stats.noMatchesHint')}
      action={<Button onClick={() => dialogs.open(ReportScore)}>{t('profile.stats.addMatch')}</Button>}
    />
  );
};

const PersonRow = ({ person, label }: { person: MatchPerson; label: string }) => {
  const { t } = useTranslation();
  const name = person.name ?? t('profile.unknownPlayer');
  return (
    <div className="flex items-center gap-3 border-t pt-3">
      <Avatar className="size-9 shrink-0">
        <AvatarImage src={person.avatar_url || undefined} alt="" />
        <AvatarFallback className="bg-primary/10 text-xs text-primary">{getInitials(name)}</AvatarFallback>
      </Avatar>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium">{name}</p>
        <p className="text-xs text-muted-foreground">{label}</p>
      </div>
      <span className="shrink-0 text-xs text-muted-foreground">
        {t('profile.stats.record', {
          wins: t('profile.stats.wins', { count: person.wins }),
          matches: t('profile.stats.inMatches', { count: person.played }),
        })}
      </span>
    </div>
  );
};
