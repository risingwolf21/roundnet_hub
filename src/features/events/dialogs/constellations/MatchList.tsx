import { sideBar } from '@/components/list/ListParts';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from '@/components/ui/empty';
import { Item } from '@/components/ui/item';
import { cn } from '@/lib/utils';
import { Pin } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { displayName, firstName } from './roster';
import { matchStats, pairKey } from './rounds';
import { Match, Team } from './types';

export const matchKey = (match: Match) => match.flat().join(',');

type MatchListProps = {
  matches: Match[];
  fullNameOf: (id: string) => string;
  ratingOf: (id: string) => number;
  /** Only while the round is drawn: matches can be pinned, and teams that already played together are marked. */
  draft?: {
    isPinned: (match: Match) => boolean;
    onTogglePin: (match: Match) => void;
    playedTogether: (team: Team) => boolean;
  };
};

/** The matches of a round, one card per net. */
export const MatchList = ({ matches, ...cardProps }: MatchListProps) => {
  const { t } = useTranslation();

  if (matches.length === 0) {
    return (
      <Empty className="rounded-xl border bg-card">
        <EmptyHeader>
          <EmptyTitle>{t('events.constellations.notEnoughPlayers')}</EmptyTitle>
          <EmptyDescription>{t('events.constellations.notEnoughPlayersHint')}</EmptyDescription>
        </EmptyHeader>
      </Empty>
    );
  }

  return (
    <div className="flex flex-col gap-2" aria-label={t('events.constellations.matches')} role="list">
      {matches.map((match, index) => (
        <MatchCard key={matchKey(match)} match={match} court={index + 1} {...cardProps} />
      ))}
    </div>
  );
};

const MatchCard = ({
  match,
  court,
  fullNameOf,
  ratingOf,
  draft,
}: Omit<MatchListProps, 'matches'> & { match: Match; court: number }) => {
  const { t } = useTranslation();
  const [teamA, teamB] = match;
  const { average, delta } = matchStats(match, ratingOf);
  const isPinned = !!draft?.isPinned(match);
  const repeatedTeams = draft ? match.filter(draft.playedTogether) : [];

  return (
    <Item
      role="listitem"
      variant="outline"
      className={cn('flex-col items-stretch gap-2 bg-card py-2.5', sideBar(isPinned ? 'warning' : 'primary'))}
    >
      <div className="flex min-w-0 items-center gap-2 text-xs text-muted-foreground">
        <span className="text-sm font-semibold text-foreground">
          {t('events.constellations.court', { number: court })}
        </span>
        {isPinned && <Badge variant="warning">{t('events.constellations.pinned')}</Badge>}
        {repeatedTeams.map((team) => (
          <Badge key={pairKey(...team)} variant="warning" className="truncate">
            {t('events.constellations.againTogether', {
              names: team.map((id) => firstName(fullNameOf(id))).join(' + '),
            })}
          </Badge>
        ))}
        <span className="ml-auto shrink-0 tabular-nums">
          {t('events.constellations.matchStats', { average, delta })}
        </span>
        {draft && (
          <Button
            variant="outline"
            size="icon-lg"
            className={cn('shrink-0', isPinned && 'border-warning bg-warning/10')}
            aria-pressed={isPinned}
            aria-label={t('events.constellations.pin')}
            onClick={() => draft.onTogglePin(match)}
          >
            <Pin />
          </Button>
        )}
      </div>
      <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 text-sm font-medium">
        <TeamNames team={teamA} fullNameOf={fullNameOf} />
        <span className="text-xs font-semibold text-muted-foreground">{t('events.constellations.versus')}</span>
        <TeamNames team={teamB} fullNameOf={fullNameOf} className="text-right" />
      </div>
    </Item>
  );
};

const TeamNames = ({
  team,
  fullNameOf,
  className,
}: {
  team: Team;
  fullNameOf: (id: string) => string;
  className?: string;
}) => (
  <div className={cn('flex min-w-0 flex-col', className)}>
    {team.map((id) => (
      <span key={id} className="truncate">
        {displayName(fullNameOf(id))}
      </span>
    ))}
  </div>
);
