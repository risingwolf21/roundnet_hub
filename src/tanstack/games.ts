import { queryClient } from '@/lib/queryClient';
import { liveSetsOf, MAX_IN_FILTER_VALUES, useLiveInvalidate } from '@/lib/useLiveInvalidate';
import { StartLevel } from '@/features/games/startLevels';
import { GamesRepository, MatchTeam } from '@/repository/GamesRepository';
import { GamesTable, UserWithGroups } from '@/types/supabaseTypes';
import { formatDateToDatabase } from '@/utils';
import { captureException } from '@sentry/react';
import { useMutation, useQuery } from '@tanstack/react-query';

export const gamesKeys = {
  all: ['games'] as const,
  matches: () => [...gamesKeys.all, 'matches'] as const,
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
    .flatMap((x) => (x.match_id ? [{ id: x.match_id, createdAt: x.created_at ?? '' }] : []))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, MAX_IN_FILTER_VALUES)
    .map((x) => x.id);
  useLiveInvalidate('matches', [{ schema: 'games', table: 'match' }, ...liveSetsOf(newestIds)], [gamesKeys.matches()]);
  return query;
};

export const usePlayerMatches = (player_id: string) => useQuery({
  queryKey: gamesKeys.playerMatches(player_id),
  queryFn: () => GamesRepository.fetchPlayerMatches(player_id),
  enabled: !!player_id,
});

/** The ranking row of a user; only loaded for people who may see the ranking (`enabled`). */
export const usePlayerRankingEntry = (userId: string, enabled: boolean) =>
  useQuery({
    queryKey: gamesKeys.ranking(),
    queryFn: () => GamesRepository.fetchRanking(),
    select: (data) => data.find((x) => x.linked_user_id === userId || x.player_id === userId) ?? null,
    enabled: !!userId && enabled,
  });

export const usePlayers = (user: UserWithGroups | null) =>
  useQuery<{ players: (PlayerWithSimpleUser | Player)[], me: PlayerWithSimpleUser | null }>({
    queryKey: gamesKeys.players(),
    queryFn: async () => {
      const result = await GamesRepository.fetchAvailablePlayers();

      const me = result.find((x) => 'id' in x && x.id === user?.id);

      return {
        players: result,
        me: me && 'id' in me ? me as PlayerWithSimpleUser : null,
      }
    }
  });

export const useCreateMatch = () =>
  useMutation({
    mutationFn: async ({
      sets,
      team_a,
      team_b,
      event,
      rating_enabled,
      is_public,
      created_by,
      playerNamesMapping,
      spezi_set,
    }: {
      sets: { team_a_score: number; team_b_score: number }[];
      team_a: MatchTeam;
      team_b: MatchTeam;
      event?: string;
      rating_enabled: boolean;
      is_public: boolean;
      created_by?: string;
      playerNamesMapping: { [key: string]: string };
      spezi_set?: { team_a_score: number; team_b_score: number; set_awarded: boolean } | null;
    }) => {
      const result = await GamesRepository.createMatchWithSets({
        sets,
        team_a,
        team_b,
        event,
        rated: rating_enabled,
        is_public,
        created_by,
        player_names: playerNamesMapping,
        spezi_set,
      });
      return result.data;
    },
    onMutate: async ({ sets, team_a, team_b }) => {
      await queryClient.cancelQueries({ queryKey: gamesKeys.matches() });

      const previousMatches = queryClient.getQueryData<UserMatchesView[]>(gamesKeys.matches());

      if (previousMatches) {
        const newMatches = [
          ...previousMatches,
          {
            team_a_name: team_a.name,
            team_b_name: team_b.name,
            set_results: sets.map((x) => x.team_a_score + ':' + x.team_b_score).join(', '),
            created_at: formatDateToDatabase(new Date()),
          },
        ] as UserMatchesView[];
        queryClient.setQueryData<UserMatchesView[]>(gamesKeys.matches(), newMatches);
      }

      return { previousMatches };
    },
    onError: (error, variables, context) => {
      captureException(error, {
        extra: {
          ...variables,
          ...error,
        },
        tags: { type: 'CreateMatch', scope: 'games' },
      });
      if (context?.previousMatches) {
        queryClient.setQueryData(gamesKeys.matches(), context.previousMatches);
      }
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: gamesKeys.matches() });
    },
  });

export const useUpsertSetsToMatch = (matchId: string) =>
  useMutation({
    mutationFn: async ({ sets }: { sets: GamesTable<'sets'>[] }) => {
      return GamesRepository.upsertSetsToMatch(matchId, sets);
    },
    onMutate: async ({ sets }) => {
      await queryClient.cancelQueries({ queryKey: gamesKeys.matches() });

      const previousMatches = queryClient.getQueryData<UserMatchesView[]>(gamesKeys.matches());

      if (previousMatches) {
        const newMatches = previousMatches.map((x) => {
          if (x.match_id === matchId) {
            return {
              ...x,
              set_scores: sets.map((x) => x.team_a_score + ':' + x.team_b_score).join(', '),
            };
          }
          return x;
        });
        queryClient.setQueryData<UserMatchesView[]>(gamesKeys.matches(), newMatches);
      }

      return { previousMatches };
    },
    onError: (error, variables, context) => {
      captureException(error, {
        extra: {
          ...variables,
          ...error,
        },
        tags: { type: 'UpsertSetsToMatch', scope: 'games' },
      });
      if (context?.previousMatches) {
        queryClient.setQueryData(gamesKeys.matches(), context.previousMatches);
      }
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: gamesKeys.matches() });
    },
  });

export const useDeleteMatch = (matchId?: string) =>
  useMutation({
    mutationFn: async () => {
      if (!matchId) {
        throw new Error('Match not found');
      }
      return GamesRepository.deleteMatch(matchId);
    },
    onMutate: async () => {
      await queryClient.cancelQueries({ queryKey: gamesKeys.matches() });

      const previousMatches = queryClient.getQueryData<UserMatchesView[]>(gamesKeys.matches());

      if (previousMatches) {
        const newMatches = previousMatches.filter((x) => x.match_id !== matchId);
        queryClient.setQueryData<UserMatchesView[]>(gamesKeys.matches(), newMatches);
      }

      return { previousMatches };
    },
    onError: (error, _variables, context) => {
      captureException(error, {
        extra: {
          ...error,
        },
        tags: { type: 'DeleteMatch', scope: 'games' },
      });
      if (context?.previousMatches) {
        queryClient.setQueryData(gamesKeys.matches(), context.previousMatches);
      }
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: gamesKeys.matches() });
    },
  });
