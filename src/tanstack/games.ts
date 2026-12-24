import { queryClient } from '@/lib/queryClient';
import { liveSetsOf, MAX_IN_FILTER_VALUES, useLiveInvalidate } from '@/lib/useLiveInvalidate';
import { StartLevel } from '@/lib/startLevels';
import { GamesRepository, MatchTeam } from '@/repository/GamesRepository';
import { GamesTable, UserWithGroups } from '@/types/supabaseTypes';
import { formatDateToDatabase } from '@/utils';
import { useMutation, useQuery } from '@tanstack/react-query';

export const gamesKeys = {
  all: ['games'] as const,
  matches: () => [...gamesKeys.all, 'matches'] as const,
  // Below matches(), so it reloads whenever a match or score changes.
  myStats: () => [...gamesKeys.matches(), 'myStats'] as const,
  match: (matchId?: string) => [...gamesKeys.matches(), matchId] as const,
  players: () => [...gamesKeys.all, 'players'] as const,
  playerMatches: (player_id: string) => [...gamesKeys.players(), player_id, 'matches'] as const,
  ranking: () => [...gamesKeys.all, 'ranking'] as const,
};

export const useRanking = () =>
  useQuery({
    queryKey: gamesKeys.ranking(),
    queryFn: () => GamesRepository.fetchRanking(),
  });

export const useWomenGap = () =>
  useQuery({
    queryKey: [...gamesKeys.all, 'womenGap'],
    queryFn: () => GamesRepository.fetchWomenGap(),
  });

export const useRankedMatches = () =>
  useQuery({
    queryKey: [...gamesKeys.all, 'rankedMatches'],
    queryFn: () => GamesRepository.fetchRankedMatches(),
    staleTime: 60 * 60 * 1000,
  });

export const useUpdateWomenGap = () =>
  useMutation({
    meta: { suppressErrorToast: true },
    mutationFn: (womenGap: number) => GamesRepository.updateWomenGap(womenGap),
    onSettled: () => queryClient.invalidateQueries({ queryKey: gamesKeys.all }),
  });

export const useAdminSetStartLevel = () =>
  useMutation({
    meta: { suppressErrorToast: true },
    mutationFn: ({ playerId, level }: { playerId: string; level: StartLevel | null }) =>
      GamesRepository.adminSetStartLevel(playerId, level),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['player_data'] }),
  });

/** Live: score changes by someone else show up without a reload. */
export const useMatch = (matchId?: string) => {
  useLiveInvalidate(
    'match',
    [
      { schema: 'games', table: 'match', filter: `id=eq.${matchId}`, allDeletes: true },
      { schema: 'games', table: 'sets', filter: `match=eq.${matchId}`, allDeletes: true },
    ],
    [gamesKeys.match(matchId)],
    !!matchId
  );
  return useQuery({
    queryKey: gamesKeys.match(matchId),
    queryFn: () => (matchId ? GamesRepository.fetchMatchWithDetails(matchId) : null),
    enabled: !!matchId,
  });
};

/**
 * Live: new matches (e.g. a published constellations round) show up without a reload; scores only for the
 * newest matches, so a saved score doesn't reload every open games list.
 */
export const useMatches = () => {
  const query = useQuery<UserMatchesView[]>({
    queryKey: gamesKeys.matches(),
    queryFn: () => GamesRepository.fetchUserMatches(),
  });
  const newestIds = (query.data ?? [])
    .flatMap((match) => (match.match_id ? [{ id: match.match_id, createdAt: match.created_at ?? '' }] : []))
    .sort((first, second) => second.createdAt.localeCompare(first.createdAt))
    .slice(0, MAX_IN_FILTER_VALUES)
    .map((match) => match.id);
  useLiveInvalidate('matches', [{ schema: 'games', table: 'match' }, ...liveSetsOf(newestIds)], [gamesKeys.matches()]);
  return query;
};

export const usePlayerMatches = (player_id: string) =>
  useQuery({
    queryKey: gamesKeys.playerMatches(player_id),
    queryFn: () => GamesRepository.fetchPlayerMatches(player_id),
    enabled: !!player_id,
  });

/** The user's own rated matches, one row per year and one for all years (year null). */
export const useMyMatchStats = (enabled: boolean) =>
  useQuery({
    queryKey: gamesKeys.myStats(),
    queryFn: () => GamesRepository.fetchMyMatchStats(),
    enabled,
    meta: { suppressErrorToast: true },
  });

/** The ranking row of a user; only loaded for people who may see the ranking (`enabled`). */
export const usePlayerRankingEntry = (userId: string, enabled: boolean) =>
  useQuery({
    queryKey: gamesKeys.ranking(),
    queryFn: () => GamesRepository.fetchRanking(),
    select: (data) => data.find((entry) => entry.linked_user_id === userId || entry.player_id === userId) ?? null,
    enabled: !!userId && enabled,
  });

export const usePlayers = (user: UserWithGroups | null) =>
  useQuery<{ players: (PlayerWithSimpleUser | Player)[]; me: PlayerWithSimpleUser | null }>({
    queryKey: gamesKeys.players(),
    queryFn: async () => {
      const players = await GamesRepository.fetchAvailablePlayers();
      // Guests have no user id.
      const users = players.filter((player): player is PlayerWithSimpleUser => 'id' in player);
      return { players, me: users.find((player) => player.id === user?.id) ?? null };
    },
  });

/** Shows a change in the match list right away, and takes it back when saving fails. */
const changeMatchListEarly = <Variables>(
  change: (matches: UserMatchesView[], variables: Variables) => UserMatchesView[]
) => ({
  onMutate: async (variables: Variables) => {
    await queryClient.cancelQueries({ queryKey: gamesKeys.matches() });
    const previousMatches = queryClient.getQueryData<UserMatchesView[]>(gamesKeys.matches());
    if (previousMatches) queryClient.setQueryData(gamesKeys.matches(), change(previousMatches, variables));
    return { previousMatches };
  },
  onError: (_error: Error, _variables: Variables, context?: { previousMatches?: UserMatchesView[] }) => {
    if (context?.previousMatches) queryClient.setQueryData(gamesKeys.matches(), context.previousMatches);
  },
  onSettled: () => {
    queryClient.invalidateQueries({ queryKey: gamesKeys.matches() });
  },
});

/** The scores as the match list has them: "21:15, 18:21". */
const toSetScores = (sets: { team_a_score: number; team_b_score: number }[]) =>
  sets.map((set) => `${set.team_a_score}:${set.team_b_score}`).join(', ');

type NewMatch = {
  sets: { team_a_score: number; team_b_score: number }[];
  team_a: MatchTeam;
  team_b: MatchTeam;
  event?: string;
  rating_enabled: boolean;
  is_public: boolean;
  created_by?: string;
  playerNamesMapping: { [key: string]: string };
  spezi_set?: { team_a_score: number; team_b_score: number; set_awarded: boolean } | null;
};

export const useCreateMatch = () =>
  useMutation({
    mutationFn: async ({ rating_enabled, playerNamesMapping, spezi_set = null, ...match }: NewMatch) => {
      const result = await GamesRepository.reportScores({
        ...match,
        spezi_set,
        rated: rating_enabled,
        player_names: playerNamesMapping,
      });
      return result.data;
    },
    ...changeMatchListEarly((matches, { sets, team_a, team_b, rating_enabled, is_public }: NewMatch) => [
      ...matches,
      {
        team_a_name: team_a.name,
        team_b_name: team_b.name,
        set_scores: toSetScores(sets),
        rated: rating_enabled,
        is_public,
        created_at: formatDateToDatabase(new Date()),
      } as UserMatchesView,
    ]),
  });

export const useUpsertSetsToMatch = (matchId: string) =>
  useMutation({
    mutationFn: ({ sets }: { sets: GamesTable<'sets'>[] }) => GamesRepository.upsertSetsToMatch(matchId, sets),
    ...changeMatchListEarly((matches, { sets }: { sets: GamesTable<'sets'>[] }) =>
      matches.map((match) => (match.match_id === matchId ? { ...match, set_scores: toSetScores(sets) } : match))
    ),
  });

export const useDeleteMatch = (matchId?: string) =>
  useMutation({
    mutationFn: async () => {
      if (!matchId) throw new Error('Match not found');
      return GamesRepository.deleteMatch(matchId);
    },
    ...changeMatchListEarly<void>((matches) => matches.filter((match) => match.match_id !== matchId)),
  });
