import { useGrants } from '@/features/auth/GrantsContext';
import { useProfile } from '@/tanstack/user';
import { useMemo, useState } from 'react';
import { playerzoneId } from '../playerzone';
import { teamOverview } from '../teamView';
import { useBundesligaSeason, useLeagueView, usePublishedLineup, useRosters, useTeamsOfPlayer } from '../useBundesliga';
import { readChoice, writeChoice, type TeamChoice } from './teamChoice';

/** Everything the Bundesliga page shows: whose team it is, its season, and the captain's lineup. */
export function useTeamPage() {
  const { user } = useGrants();
  const { data: profile } = useProfile(user.id);
  const rgId = profile?.player?.rg_id;
  const myPlayerId = playerzoneId(rgId);

  const season = useBundesligaSeason();
  const leagues = useMemo(() => season.data?.leagues ?? [], [season.data]);
  const myTeams = useTeamsOfPlayer(myPlayerId, leagues);

  // The team on screen: the one the user picked, else their own.
  const [choice, setChoice] = useState<TeamChoice | null>(readChoice);
  const myFirstTeam = myTeams.data?.[0];
  const mine = myFirstTeam ? { leagueId: myFirstTeam.league_id, teamId: myFirstTeam.pz_team_id } : null;
  const shown = choice ?? mine;
  const isMine =
    !!shown && !!myTeams.data?.some((team) => team.league_id === shown.leagueId && team.pz_team_id === shown.teamId);

  const view = useLeagueView(shown?.leagueId);
  const overview = useMemo(
    () => (view.data && shown ? teamOverview(view.data, shown.teamId, myPlayerId) : null),
    [view.data, shown, myPlayerId]
  );

  // The captain's lineup of the next match day; only my own team's players can read it.
  const published = usePublishedLineup(
    isMine ? shown.leagueId : null,
    overview?.next?.group.pz_group_id,
    shown?.teamId
  );
  const rosters = useRosters(published.data ? shown?.leagueId : undefined, shown ? [shown.teamId] : []);
  const roster = shown ? (rosters.data?.[shown.teamId] ?? []) : [];

  const choose = (next: TeamChoice | null) => {
    setChoice(next);
    writeChoice(next);
  };

  return {
    rgId,
    myPlayerId,
    leagues,
    league: leagues.find((league) => league.id === shown?.leagueId) ?? null,
    shown,
    isMine,
    /** The user looks at a picked team and has an own one to go back to. */
    canGoBackToMine: !!choice && !!mine,
    choose,
    view: view.data,
    overview,
    publishedLineup: published.data ?? null,
    playerNames: Object.fromEntries(roster.map((player) => [player.id, player.name])),
    isLoading: season.isLoading || myTeams.isLoading || (!!shown && view.isLoading),
    isError: season.isError || myTeams.isError || view.isError,
    refetch: () => {
      season.refetch();
      myTeams.refetch();
      view.refetch();
    },
  };
}
