import { sideBar } from '@/components/list/ListParts';
import { useGrants } from '@/features/auth/GrantsContext';
import { cn } from '@/lib/utils';
import { useProfile } from '@/tanstack/user';
import { ChevronRight } from 'lucide-react';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { gamesOfPlayer, type MyGame } from './lineup';
import { matchdayDate, playerzoneId } from './playerzone';
import { teamOverview, type TeamMatchday } from './teamView';
import { boardDef } from './types';
import { useBundesligaSeason, useLeagueView, usePublishedLineup, useTeamsOfPlayer } from './useBundesliga';

/** Home: my games of the next match day, once my captain published the lineup. Nothing otherwise. */
export function BundesligaHomeRow() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const myNextGames = useMyNextGames();
  if (!myNextGames) return null;
  const { matchday, games } = myNextGames;

  return (
    <button
      type="button"
      onClick={() => navigate('/bundesliga')}
      className={cn('flex w-full items-center gap-3 rounded-xl border bg-card p-3 text-left', sideBar('primary'))}
    >
      {matchday.group.play_date && <DateTile date={matchdayDate(matchday.group.play_date)} />}
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate text-sm font-medium">{t('bundesliga.home.title', { number: matchday.number })}</span>
        <span className="truncate text-xs text-muted-foreground">
          {[matchday.group.city, t('bundesliga.home.games', { count: games.length })].filter(Boolean).join(' · ')}
        </span>
        <span className="truncate text-xs text-muted-foreground">{boardsPerOpponent(matchday, games)}</span>
      </span>
      <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
    </button>
  );
}

/** The next match day of my team with the games I am set for, or null when there are none. */
function useMyNextGames(): { matchday: TeamMatchday; games: MyGame[] } | null {
  const { user } = useGrants();
  const { data: profile } = useProfile(user.id);
  const myPlayerId = playerzoneId(profile?.player?.rg_id);

  const season = useBundesligaSeason();
  const myTeams = useTeamsOfPlayer(myPlayerId, season.data?.leagues ?? []);
  const team = myTeams.data?.[0];
  const { data: view } = useLeagueView(team?.league_id);
  const matchday = useMemo(
    () => (view && team ? teamOverview(view, team.pz_team_id, myPlayerId)?.next : null),
    [view, team, myPlayerId]
  );
  const { data: published } = usePublishedLineup(team?.league_id, matchday?.group.pz_group_id, team?.pz_team_id);

  if (!matchday || !published || !myPlayerId) return null;
  const games = gamesOfPlayer(published.lineups, opponentIdsOf(matchday), myPlayerId);
  return games.length > 0 ? { matchday, games } : null;
}

const opponentIdsOf = (matchday: TeamMatchday) => matchday.encounters.map((encounter) => encounter.opponent.pz_team_id);

/** "Open 1, Mixed 2 · Open 2": my boards, per opponent. */
const boardsPerOpponent = (matchday: TeamMatchday, games: MyGame[]) =>
  opponentIdsOf(matchday)
    .map((opponentId) => games.filter((game) => game.opponentTeamId === opponentId))
    .filter((gamesAgainst) => gamesAgainst.length > 0)
    .map((gamesAgainst) => gamesAgainst.map((game) => boardDef(game.board).label).join(', '))
    .join(' · ');

const DateTile = ({ date }: { date: Date }) => {
  const { i18n } = useTranslation();
  const format = (options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat(i18n.resolvedLanguage, options).format(date);
  return (
    <span className="flex w-12 shrink-0 flex-col items-center rounded-lg bg-primary/10 py-1 text-primary">
      <span className="text-[10px] font-semibold uppercase">{format({ weekday: 'short' })}</span>
      <span className="text-lg font-semibold leading-none">{format({ day: 'numeric' })}</span>
      <span className="text-[10px] font-semibold uppercase">{format({ month: 'short' })}</span>
    </span>
  );
};
