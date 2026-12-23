import { sideBar } from '@/components/list/ListParts';
import { Avatar, AvatarFallback, AvatarGroup, AvatarImage } from '@/components/ui/avatar';
import { Item, ItemActions, ItemContent, ItemDescription, ItemTitle } from '@/components/ui/item';
import { cn } from '@/lib/utils';
import type { ChallengeRepository } from '@/repository/ChallengeRepository';
import groupBy from 'lodash.groupby';
import { ChevronRight } from 'lucide-react';
import { useTranslation } from 'react-i18next';

const MEDALS: Record<number, string> = { 1: '🥇', 2: '🥈', 3: '🥉' };

type ArchivedChallenge = Awaited<ReturnType<typeof ChallengeRepository.fetchPodiums>>[number];
type Place = { rank: number; players: ArchivedChallenge['podium'] };

/** Ended challenge: the winner on top, places 2 and 3 in one muted line. Tied players share a place. */
export const ArchivedChallengeRow = ({
  challenge,
  selected,
  onClick,
}: {
  challenge: ArchivedChallenge;
  selected: boolean;
  onClick: () => void;
}) => {
  const { t, i18n } = useTranslation();
  const dateFormat = new Intl.DateTimeFormat(i18n.resolvedLanguage, { dateStyle: 'medium' });
  const [first, ...others] = placesOf(challenge);

  return (
    <Item
      variant="outline"
      aria-current={selected || undefined}
      className={cn(sideBar('neutral'), selected && 'bg-primary/5 ring-1 ring-primary/40')}
      onClick={onClick}
    >
      <ItemContent>
        <ItemTitle className="line-clamp-2">{challenge.challenge_name}</ItemTitle>
        {challenge.end_date && (
          <ItemDescription>
            {t('challenge.list.endedOn', { date: dateFormat.format(new Date(challenge.end_date)) })}
          </ItemDescription>
        )}
        {first ? <Winners place={first} /> : <NoPoints />}
        {others.length > 0 && (
          <p className="truncate px-2 text-xs text-muted-foreground">
            {others.map((place) => `${MEDALS[place.rank] ?? `#${place.rank}`} ${names(place)}`).join(' · ')}
          </p>
        )}
      </ItemContent>
      <ItemActions>
        <ChevronRight className="size-4 text-muted-foreground" />
      </ItemActions>
    </Item>
  );
};

const placesOf = (challenge: ArchivedChallenge): Place[] =>
  Object.entries(groupBy(challenge.podium, (player) => player.rank))
    .map(([rank, players]) => ({ rank: Number(rank), players }))
    .sort((a, b) => a.rank - b.rank);

const names = (place: Place) => place.players.map((player) => player.name).join(', ');

const Winners = ({ place }: { place: Place }) => {
  const { t } = useTranslation();
  return (
    <div className="mt-1 flex items-center gap-2 rounded-lg bg-primary/10 px-2 py-1.5">
      <span className="shrink-0 text-lg leading-none" role="img" aria-label={t('challenge.info.place', { place: 1 })}>
        {MEDALS[place.rank]}
      </span>
      <AvatarGroup className="shrink-0">
        {place.players.slice(0, 3).map((player) => (
          <Avatar key={player.user_id} size="sm">
            <AvatarImage src={player.image_url || undefined} alt={player.name} />
            <AvatarFallback>{player.name.charAt(0)}</AvatarFallback>
          </Avatar>
        ))}
      </AvatarGroup>
      <span className="min-w-0 flex-1 truncate text-sm font-medium">{names(place)}</span>
      <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
        {t('challenge.info.points', { count: place.players[0].score })}
      </span>
    </div>
  );
};

const NoPoints = () => {
  const { t } = useTranslation();
  return <p className="text-xs text-muted-foreground">{t('challenge.list.noPoints')}</p>;
};
