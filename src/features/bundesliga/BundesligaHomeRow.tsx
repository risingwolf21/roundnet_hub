import { sideBar } from '@/components/list/ListParts';
import { useGrants } from '@/features/auth/GrantsContext';
import { cn } from '@/lib/utils';
import { useProfile } from '@/tanstack/user';
import { ChevronRight } from 'lucide-react';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { gamesOfPlayer } from './lineup';
import { teamOverview } from './teamView';
import { boardDef } from './types';
import { useBundesligaSeason, useLeagueView, usePublishedLineup, useTeamsOfPlayer } from './useBundesliga';

/** Home: my games of the next match day, once my captain published the lineup. Nothing otherwise. */
export function BundesligaHomeRow() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const { user } = useGrants();
  const { data: profile } = useProfile(user.id);
  const myPlayerId = profile?.player?.rg_id?.match(/\d+/)?.[0] ?? null;

  const season = useBundesligaSeason();
  const myTeams = useTeamsOfPlayer(myPlayerId, season.data?.leagues ?? []);
  const team = myTeams.data?.[0] ?? null;
  const view = useLeagueView(team?.league_id);
  const next = useMemo(
    () => (view.data && team ? (teamOverview(view.data, team.pz_team_id, myPlayerId)?.next ?? null) : null),
    [view.data, team, myPlayerId]
  );
  const published = usePublishedLineup(team?.league_id, next?.group.pz_group_id, team?.pz_team_id);

  if (!next || !published.data || !myPlayerId) return null;
  const opponentIds = next.encounters.map((e) => e.opponent.pz_team_id);
  const games = gamesOfPlayer(published.data.lineups, opponentIds, myPlayerId);
  if (games.length === 0) return null;

  // "Open 1, Mixed 2 · Open 2": my boards, per opponent.
  const boards = opponentIds
    .map((id) =>
      games
        .filter((g) => g.opponentTeamId === id)
        .map((g) => boardDef(g.board).label)
        .join(', ')
    )
    .filter(Boolean)
    .join(' · ');
  const date = next.group.play_date ? new Date(`${next.group.play_date}T12:00:00`) : null;
  const part = (options: Intl.DateTimeFormatOptions) =>
    date ? new Intl.DateTimeFormat(i18n.resolvedLanguage, options).format(date) : null;

  return (
    <button
      type="button"
      onClick={() => navigate('/bundesliga')}
      className={cn('flex w-full items-center gap-3 rounded-xl border bg-card p-3 text-left', sideBar('primary'))}
    >
      {date && (
        <span className="flex w-12 shrink-0 flex-col items-center rounded-lg bg-primary/10 py-1 text-primary">
          <span className="text-[10px] font-semibold uppercase">{part({ weekday: 'short' })}</span>
          <span className="text-lg font-semibold leading-none">{part({ day: 'numeric' })}</span>
          <span className="text-[10px] font-semibold uppercase">{part({ month: 'short' })}</span>
        </span>
      )}
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate text-sm font-medium">{t('bundesliga.home.title', { number: next.number })}</span>
        <span className="truncate text-xs text-muted-foreground">
          {[next.group.city, t('bundesliga.home.games', { count: games.length })].filter(Boolean).join(' · ')}
        </span>
        <span className="truncate text-xs text-muted-foreground">{boards}</span>
      </span>
      <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
    </button>
  );
}
