import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { ChevronDown } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { TeamLogo } from '../components/TeamLogo';
import { gamesOfPlayer, type MyGame } from '../lineup';
import { formatPublishedAt } from '../playerzone';
import type { BundesligaTeam, PublishedLineup as Published } from '../repository';
import { type Block, BOARDS, boardDef, type Lineup } from '../types';

/** Player id → name, for the players of the shown team. */
type PlayerNames = Record<string, string>;

/**
 * The captain's published lineup inside the next match day: my games per opponent, and the whole
 * lineup behind a toggle.
 */
export const PublishedLineup = ({
  published,
  opponents,
  names,
  myPlayerId,
}: {
  published: Published;
  opponents: BundesligaTeam[];
  names: PlayerNames;
  myPlayerId: string | null;
}) => {
  const { t, i18n } = useTranslation();
  const [showAll, setShowAll] = useState(false);
  const publishedAt = formatPublishedAt(published.published_at, i18n.resolvedLanguage);

  return (
    <div className="flex flex-col gap-2 border-t pt-3">
      <MyGames published={published} opponents={opponents} names={names} myPlayerId={myPlayerId} />
      <Button
        variant="ghost"
        size="sm"
        className="self-start px-0 text-primary"
        aria-expanded={showAll}
        onClick={() => setShowAll((isShown) => !isShown)}
      >
        <ChevronDown className={cn('transition-transform', showAll && 'rotate-180')} />
        {showAll ? t('bundesliga.lineup.hideAll') : t('bundesliga.lineup.showAll')}
      </Button>
      {showAll &&
        opponents
          .filter((opponent) => published.lineups[opponent.pz_team_id])
          .map((opponent) => (
            <WholeLineup
              key={opponent.pz_team_id}
              opponent={opponent}
              lineup={published.lineups[opponent.pz_team_id]}
              names={names}
              myPlayerId={myPlayerId}
            />
          ))}
      <p className="text-xs text-muted-foreground">{t('bundesliga.lineup.publishedAt', { date: publishedAt })}</p>
    </div>
  );
};

/** The games I am set for, grouped by opponent. */
const MyGames = ({
  published,
  opponents,
  names,
  myPlayerId,
}: {
  published: Published;
  opponents: BundesligaTeam[];
  names: PlayerNames;
  myPlayerId: string | null;
}) => {
  const { t } = useTranslation();
  const opponentIds = opponents.map((opponent) => opponent.pz_team_id);
  const myGames = myPlayerId ? gamesOfPlayer(published.lineups, opponentIds, myPlayerId) : [];
  const gamesAgainst = (opponent: BundesligaTeam) =>
    myGames.filter((game) => game.opponentTeamId === opponent.pz_team_id);
  return (
    <>
      <div className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        {t('bundesliga.lineup.myGames', { count: myGames.length })}
      </div>
      {myGames.length === 0 && <p className="text-xs text-muted-foreground">{t('bundesliga.lineup.notSet')}</p>}
      {opponents
        .filter((opponent) => gamesAgainst(opponent).length > 0)
        .map((opponent) => (
          <div key={opponent.pz_team_id} className="flex flex-col gap-1.5">
            <OpponentLine team={opponent} />
            <ul className="flex flex-col gap-1.5">
              {gamesAgainst(opponent).map((game) => (
                <MyGameRow key={game.board} game={game} names={names} />
              ))}
            </ul>
          </div>
        ))}
    </>
  );
};

/** One of my games: the board, my partner, and the time block it is played in. */
const MyGameRow = ({ game, names }: { game: MyGame; names: PlayerNames }) => {
  const { t } = useTranslation();
  const { label, block } = boardDef(game.board);
  return (
    <li className="flex items-center gap-2 rounded-lg bg-primary/10 px-3 py-2 text-sm">
      <span className="w-16 shrink-0 font-semibold">{label}</span>
      <span className="min-w-0 flex-1 truncate">
        {game.partnerId
          ? t('bundesliga.lineup.with', { name: names[game.partnerId] ?? game.partnerId })
          : t('bundesliga.lineup.partnerOpen')}
      </span>
      <span className="shrink-0 text-xs text-muted-foreground">{t('bundesliga.lineup.block', { block })}</span>
    </li>
  );
};

/** All boards against one opponent, by time block; the boards I play are highlighted. */
const WholeLineup = ({
  opponent,
  lineup,
  names,
  myPlayerId,
}: {
  opponent: BundesligaTeam;
  lineup: Partial<Lineup>;
  names: PlayerNames;
  myPlayerId: string | null;
}) => {
  const { t } = useTranslation();
  const seatName = (playerId: string | null) =>
    playerId ? (names[playerId] ?? playerId) : t('bundesliga.lineup.free');
  return (
    <div className="flex flex-col gap-1.5 border-t pt-2">
      <OpponentLine team={opponent} />
      {(['A', 'B'] satisfies Block[]).map((block) => (
        <div key={block} className="flex flex-col gap-1">
          <div className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            {t('bundesliga.lineup.block', { block })}
          </div>
          <dl className="grid grid-cols-[4rem_1fr] gap-x-2 gap-y-1 text-xs">
            {BOARDS.filter((board) => board.block === block).map((board) => {
              const seats = lineup[board.id] ?? [null, null];
              const isMyBoard = !!myPlayerId && seats.includes(myPlayerId);
              return (
                <div key={board.id} className="contents">
                  <dt className="font-semibold">{board.label}</dt>
                  <dd className={cn('min-w-0 truncate', isMyBoard && 'font-semibold text-primary')}>
                    {seats.map(seatName).join(' · ')}
                  </dd>
                </div>
              );
            })}
          </dl>
        </div>
      ))}
    </div>
  );
};

const OpponentLine = ({ team }: { team: BundesligaTeam }) => {
  const { t } = useTranslation();
  return (
    <div className="flex min-w-0 items-center gap-2 text-sm font-semibold">
      <TeamLogo name={team.name} logoUrl={team.logo_url} className="size-5 shrink-0" letterClassName="text-[9px]" />
      <span className="truncate">{t('bundesliga.lineup.versus', { name: team.name })}</span>
    </div>
  );
};
