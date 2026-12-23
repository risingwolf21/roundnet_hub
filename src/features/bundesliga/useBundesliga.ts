import { queryClient } from '@/lib/queryClient';
import { useMutation, useQuery } from '@tanstack/react-query';
import { BundesligaRepository, type BundesligaLeague, type LeagueView } from './repository';
import type { Lineup } from './types';
import { plannerMatchDays, type PlannerMatchDay } from './teamView';

export const bundesligaKeys = {
  all: ['bundesliga'] as const,
  season: () => [...bundesligaKeys.all, 'season'] as const,
  league: (leagueId: number) => [...bundesligaKeys.all, 'league', leagueId] as const,
  teamsOfPlayer: (pzPlayerId: string) => [...bundesligaKeys.all, 'teams_of_player', pzPlayerId] as const,
  rosters: (leagueId: number, teamIds: string[]) => [...bundesligaKeys.all, 'rosters', leagueId, ...teamIds] as const,
  lineup: (leagueId: number, groupId: string, teamId: string) =>
    [...bundesligaKeys.all, 'lineup', leagueId, groupId, teamId] as const,
};

/** The data changes once a week, so ten minutes old is still fresh. */
const STALE = 10 * 60 * 1000;
/** A captain may publish shortly before a match day: look again after a minute. */
const LINEUP_STALE = 60 * 1000;

export const useBundesligaSeason = () =>
  useQuery({ queryKey: bundesligaKeys.season(), queryFn: () => BundesligaRepository.fetchSeason(), staleTime: STALE });

export const useLeagueView = (leagueId: number | null | undefined) =>
  useQuery<LeagueView>({
    queryKey: bundesligaKeys.league(leagueId ?? 0),
    enabled: !!leagueId,
    queryFn: () => BundesligaRepository.fetchLeagueView(leagueId!),
    staleTime: STALE,
  });

/** The teams whose roster lists this playerzone player (the number of their RG ID). */
export const useTeamsOfPlayer = (pzPlayerId: string | null, leagues: BundesligaLeague[]) =>
  useQuery({
    queryKey: bundesligaKeys.teamsOfPlayer(pzPlayerId ?? ''),
    enabled: !!pzPlayerId && leagues.length > 0,
    queryFn: () =>
      BundesligaRepository.fetchTeamsOfPlayer(
        pzPlayerId!,
        leagues.map((league) => league.id)
      ),
    staleTime: STALE,
  });

export interface PlannerTeam {
  teamId: string;
  teamVersionId: string;
  name: string;
  logoUrl: string | null;
  rgxTotal: number | null;
}

export interface PlannerLeagueData {
  /** Database id of the league, for its rosters. */
  leagueDbId: number;
  leagueName: string;
  leagues: { id: string; name: string }[];
  teams: PlannerTeam[];
  matchDays: PlannerMatchDay[];
}

/** The planner's view of a league, by playerzone teams page id (what the planner stores). */
export const useLeagueData = (teamsPageId: string | undefined) => {
  const season = useBundesligaSeason();
  const leagues = season.data?.leagues ?? [];
  const league = leagues.find((candidate) => candidate.teams_page_id === teamsPageId) ?? leagues[0];
  const view = useLeagueView(league?.id);
  const data: PlannerLeagueData | undefined =
    league && view.data
      ? {
          leagueDbId: league.id,
          leagueName: league.name,
          leagues: leagues.map(({ teams_page_id, name }) => ({ id: teams_page_id, name })),
          teams: plannerTeams(view.data),
          matchDays: plannerMatchDays(view.data),
        }
      : undefined;
  return {
    data,
    isLoading: season.isLoading || view.isLoading,
    isError: season.isError || view.isError,
    error: season.error ?? view.error,
  };
};

/** The league's teams, strongest first. */
const plannerTeams = (view: LeagueView): PlannerTeam[] =>
  [...view.teams]
    .sort((a, b) => (b.rgx_total ?? 0) - (a.rgx_total ?? 0))
    .map((team) => ({
      teamId: team.pz_team_id,
      teamVersionId: team.pz_team_version_id,
      name: team.name,
      logoUrl: team.logo_url,
      rgxTotal: team.rgx_total,
    }));

/** Rosters of the given teams of a league. Keyed by the sorted team ids so selections dedupe. */
export const useRosters = (leagueDbId: number | undefined, teamIds: string[]) => {
  const sorted = [...new Set(teamIds)].sort();
  return useQuery({
    queryKey: bundesligaKeys.rosters(leagueDbId ?? 0, sorted),
    enabled: !!leagueDbId && sorted.length > 0,
    queryFn: () => BundesligaRepository.fetchRosters(leagueDbId!, sorted),
    staleTime: STALE,
  });
};

/** The published lineup of a team for a match-day group; only the team's own players get one. */
export const usePublishedLineup = (
  leagueId: number | null | undefined,
  groupId: string | null | undefined,
  teamId: string | null | undefined
) =>
  useQuery({
    queryKey: bundesligaKeys.lineup(leagueId ?? 0, groupId ?? '', teamId ?? ''),
    enabled: !!leagueId && !!groupId && !!teamId,
    queryFn: () => BundesligaRepository.fetchPublishedLineup(leagueId!, groupId!, teamId!),
    staleTime: LINEUP_STALE,
  });

/** Captain: publish a match day's lineups for the team. */
export const usePublishLineup = () =>
  useMutation({
    meta: { suppressErrorToast: true },
    mutationFn: (plan: { leagueId: number; groupId: string; teamId: string; lineups: Record<string, Lineup> }) =>
      BundesligaRepository.publishLineup(plan.leagueId, plan.groupId, plan.teamId, plan.lineups),
    onSuccess: (_publishedAt, { leagueId, groupId, teamId }) =>
      queryClient.invalidateQueries({ queryKey: bundesligaKeys.lineup(leagueId, groupId, teamId) }),
  });

// ---- admin -----------------------------------------------------------------

export const useSetBundesligaSeason = () =>
  useMutation({
    meta: { suppressErrorToast: true },
    mutationFn: (link: string) => BundesligaRepository.setSeason(link),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: bundesligaKeys.all }),
  });

export const useDiscoverBundesligaLeagues = () =>
  useMutation({ meta: { suppressErrorToast: true }, mutationFn: () => BundesligaRepository.discoverLeagues() });

export const useRefreshBundesligaLeague = () =>
  useMutation({
    meta: { suppressErrorToast: true },
    mutationFn: (leagueId: number) => BundesligaRepository.refreshLeague(leagueId),
  });

/** Admin: one call of the games refresh of a league; repeat while `pending` > 0. */
export const useRefreshBundesligaGames = () =>
  useMutation({
    meta: { suppressErrorToast: true },
    mutationFn: (leagueId: number) => BundesligaRepository.refreshGames(leagueId),
  });

/** After a refresh run: show the new data everywhere. */
export const invalidateBundesliga = () => queryClient.invalidateQueries({ queryKey: bundesligaKeys.all });
