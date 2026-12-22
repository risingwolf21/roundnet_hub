import type { StartLevel } from '@/lib/startLevels';
import { supabase } from '@/lib/supabase';
import { GamesTable } from '@/types/supabaseTypes';
import { PostgrestSingleResponse } from '@supabase/supabase-js';
import { fetchSimpleUser } from './UserRepository';

/** One side of a new match; the levels are only used when the match creates a guest. */
export type MatchTeam = {
  player_1: string;
  player_1_level?: StartLevel | null;
  player_2: string;
  player_2_level?: StartLevel | null;
  name: string;
};

export const fetchMatch = () =>
  supabase.schema('games').from('match').select(`
      *,
      a_player_1: players!a_player_1(*),
      a_player_2: players!a_player_2(*),
      b_player_1: players!b_player_1(*),
      b_player_2: players!b_player_2(*),
      sets(*)
  `);

// Legacy users have player = user id, newer users are linked via linked_user_id.
export const userIdOfPlayer = (player: GamesTable<'players'>) => player.linked_user_id ?? player.player;
export const playersOfUsersFilter = (userIds: string[]) =>
  `linked_user_id.in.(${userIds.join(',')}),player.in.(${userIds.join(',')})`;

export const GamesRepository = {
  /** Moves a guest player's matches to a user's own player (admin). */
  mergeGuestPlayer(guestPlayerId: string, targetUserId: string) {
    return supabase
      .schema('games')
      .rpc('merge_guest_player', { guest_player_id: guestPlayerId, target_user_id: targetUserId });
  },

  async fetchPlayersOfUsers(userIds: string[]) {
    const result = await supabase
      .schema('games')
      .from('players')
      .select('*')
      .or(playersOfUsersFilter(userIds))
      .throwOnError();
    return result.data ?? [];
  },

  async fetchGamesForEvent(eventId: string): Promise<FullMatch[]> {
    const result = await fetchMatch().eq('event', eventId).throwOnError();
    return result.data ?? [];
  },

  /** Guest players (no app account) with a name who played at least one match, e.g. to take them over in constellations. */
  async fetchGuestPlayers() {
    const result = await supabase.schema('games').rpc('guest_players').throwOnError();
    return result.data ?? [];
  },

  async fetchAvailablePlayers(): Promise<(PlayerWithSimpleUser | Player)[]> {
    const [{ data: simpleUsers }, { data: linkedPlayers }, { data: guestPlayers }] = await Promise.all([
      fetchSimpleUser(),
      supabase.schema('games').from('players').select('*').not('linked_user_id', 'is', null),
      supabase.schema('games').from('players').select('*').is('linked_user_id', null),
    ]);

    // Join on linked_user_id (the canonical link, cf. ownPlayerFilter in PlayerDataRepository).
    // Older accounts happen to have player = user id, but players created by trg_user_to_player
    // get a random player id — keyed by `player`, such users showed up twice in the picker: once as
    // "Unknown" (their real player) and once as a bare user without player data.
    const byUserId = new Map<string, object>(linkedPlayers?.map((p) => [p.linked_user_id!, p]));
    simpleUsers?.forEach((u) => byUserId.set(u.id, { ...byUserId.get(u.id), ...u }));
    const merged = [...byUserId.values()] as PlayerWithSimpleUser[];

    const guests: Player[] = guestPlayers ?? [];

    return [...merged, ...guests].sort((x, y) => {
      const nameX = 'name' in x ? (x.name as string) : (x.display_name ?? '');
      const nameY = 'name' in y ? (y.name as string) : (y.display_name ?? '');
      return nameX.localeCompare(nameY);
    });
  },

  async reportScores({
    sets,
    team_a,
    team_b,
    event,
    created_by,
    rated,
    is_public,
    player_names,
    player_genders,
    player_indexes,
  }: {
    sets: { team_a_score: number; team_b_score: number }[];
    team_a: MatchTeam;
    team_b: MatchTeam;
    event?: string;
    created_by?: string;
    rated?: boolean;
    is_public?: boolean;
    player_names?: { [key: string]: string };
    /** Gender ('m' / 'w') of players the match creates, e.g. guests from constellations. */
    player_genders?: { [key: string]: string };
    /** Start index of new guests, typed in by people who build constellations (others are ignored). */
    player_indexes?: { [key: string]: number };
  }): Promise<PostgrestSingleResponse<string>> {
    return supabase
      .schema('games')
      .rpc('add_match_with_sets', {
        match_sets: sets.map((x) => ({ team_a_score: x.team_a_score, team_b_score: x.team_b_score })),
        player_1a: team_a.player_1,
        player_1a_level: team_a.player_1_level ?? null,
        player_2a: team_a.player_2,
        player_2a_level: team_a.player_2_level ?? null,
        player_1b: team_b.player_1,
        player_1b_level: team_b.player_1_level ?? null,
        player_2b: team_b.player_2,
        player_2b_level: team_b.player_2_level ?? null,
        event,
        created_by,
        rated,
        is_public,
        player_names,
        player_genders,
        player_indexes,
      })
      .throwOnError();
  },

  /** Rank of every player within their ranking category (Open/Women); the Hub index itself stays hidden. */
  async fetchRanking() {
    const result = await supabase.schema('games').rpc('ranking').throwOnError();
    return result.data ?? [];
  },

  /** The hidden Hub index, only for people who build constellations (checked in the database). */
  async fetchHubIndexes(playerIds: string[]) {
    if (playerIds.length === 0) return new Map<string, number>();
    const result = await supabase.schema('games').rpc('hub_indexes', { p_players: playerIds }).throwOnError();
    return new Map((result.data ?? []).map((x) => [x.player, Number(x.hub_index)]));
  },

  async adminSetStartLevel(playerId: string, level: StartLevel | null) {
    await supabase.schema('games').rpc('admin_set_start_level', { p_player: playerId, p_level: level }).throwOnError();
  },

  /** Women RG index minus open RG index; women without an open index start this much lower. */
  async fetchWomenGap() {
    const result = await supabase
      .schema('games')
      .from('elo_config')
      .select('women_gap')
      .eq('id', 1)
      .single()
      .throwOnError();
    return Number(result.data.women_gap);
  },

  /** Rated matches a player needs for a rank (elo_config.ranked_matches). */
  async fetchRankedMatches() {
    const result = await supabase
      .schema('games')
      .from('elo_config')
      .select('ranked_matches')
      .eq('id', 1)
      .single()
      .throwOnError();
    return result.data.ranked_matches;
  },

  /** Only games.admin; replays the whole history in the database. */
  async updateWomenGap(womenGap: number) {
    await supabase
      .schema('games')
      .from('elo_config')
      .update({ women_gap: womenGap })
      .eq('id', 1)
      .select('id')
      .single()
      .throwOnError();
  },

  async fetchMatchWithDetails(matchId: string) {
    // Single query: embed player rows via FK aliases to avoid a separate players fetch
    const { data: match } = await supabase
      .schema('games')
      .from('match')
      .select(
        `
        *,
        sets(*),
        elo_history!elo_history_match_fkey(id, user, kind, direction),
        a_player_1_info: players!a_player_1(*),
        a_player_2_info: players!a_player_2(*),
        b_player_1_info: players!b_player_1(*),
        b_player_2_info: players!b_player_2(*)
      `
      )
      .eq('id', matchId)
      .maybeSingle()
      .throwOnError();

    if (!match) return null;

    const playerInfos = [
      match.a_player_1_info,
      match.a_player_2_info,
      match.b_player_1_info,
      match.b_player_2_info,
    ] as any[];

    const userIds = playerInfos.map((p) => p?.linked_user_id).filter((id): id is string => Boolean(id));

    const { data: users } =
      userIds.length > 0
        ? await supabase.from('user').select('*').in('id', userIds).throwOnError()
        : { data: [] as any[] };

    const getUser = (playerId: string | null) => {
      if (!playerId) return { player: null, user: null };
      const player = playerInfos.find((p) => p?.player === playerId) ?? null;
      const user = users?.find((u) => u.id === player?.linked_user_id) ?? null;
      return { player, user };
    };

    return {
      ...match,
      player_1a: getUser(match.a_player_1),
      player_2a: getUser(match.a_player_2),
      player_1b: getUser(match.b_player_1),
      player_2b: getUser(match.b_player_2),
    };
  },

  async fetchUserMatches(): Promise<UserMatchesView[]> {
    const result = await supabase
      .schema('games')
      .from('user_matches')
      .select('*')
      .returns<UserMatchesView[]>()
      .throwOnError();
    return result.data ?? [];
  },

  async fetchPlayerMatches(playerId: string) {
    const result = await supabase
      .schema('games')
      .from('user_matches')
      .select('*')
      .or(`team_a_p1.eq.${playerId},team_a_p2.eq.${playerId},team_b_p1.eq.${playerId},team_b_p2.eq.${playerId}`)
      .order('created_at', { ascending: false })
      .throwOnError();
    return result.data ?? [];
  },

  async createMatchWithSets(params: {
    sets: { team_a_score: number; team_b_score: number }[];
    team_a: MatchTeam;
    team_b: MatchTeam;
    event?: string;
    rated: boolean;
    is_public: boolean;
    created_by?: string;
    player_names: { [key: string]: string };
    spezi_set?: { team_a_score: number; team_b_score: number; set_awarded: boolean } | null;
  }): Promise<PostgrestSingleResponse<string>> {
    return supabase
      .schema('games')
      .rpc('add_match_with_sets', {
        match_sets: params.sets.map((x) => ({ team_a_score: x.team_a_score, team_b_score: x.team_b_score })),
        player_1a: params.team_a.player_1,
        player_1a_level: params.team_a.player_1_level ?? null,
        player_2a: params.team_a.player_2,
        player_2a_level: params.team_a.player_2_level ?? null,
        player_1b: params.team_b.player_1,
        player_1b_level: params.team_b.player_1_level ?? null,
        player_2b: params.team_b.player_2,
        player_2b_level: params.team_b.player_2_level ?? null,
        event: params.event,
        rated: params.rated,
        is_public: params.is_public,
        created_by: params.created_by,
        player_names: params.player_names,
        spezi_set: params.spezi_set ?? null,
      })
      .throwOnError();
  },

  async upsertSetsToMatch(matchId: string, sets: GamesTable<'sets'>[]) {
    const upserted =
      sets.length > 0
        ? ((await supabase.schema('games').from('sets').upsert(sets).select('*').throwOnError()).data ?? [])
        : [];

    // Remove all sets of this match that are no longer part of the list.
    const keepIds = upserted.map((x) => x.id);
    let deleteQuery = supabase.schema('games').from('sets').delete().eq('match', matchId);
    if (keepIds.length > 0) {
      deleteQuery = deleteQuery.not('id', 'in', `(${keepIds.join(',')})`);
    }
    await deleteQuery.throwOnError();

    return upserted;
  },

  /**
   * Deletes the matches of a round saved from the constellations page (latest match of these four players the user
   * created without an event). Returns the teams of the matches that stay because scores were entered already.
   */
  async deleteConstellationRound(userId: string, round: [[string, string], [string, string]][]) {
    const found = await Promise.all(
      round.map(async ([[a1, a2], [b1, b2]]) => {
        const { data } = await supabase
          .schema('games')
          .from('match')
          .select('id')
          .eq('created_by', userId)
          .is('event', null)
          .eq('a_player_1', a1)
          .eq('a_player_2', a2)
          .eq('b_player_1', b1)
          .eq('b_player_2', b2)
          .order('created_at', { ascending: false })
          .limit(1)
          .throwOnError();
        return data?.[0]?.id as string | undefined;
      })
    );
    const ids = found.filter((id): id is string => !!id);
    const { data: deleted } = ids.length
      ? await supabase.schema('games').from('match').delete().in('id', ids).select('id').throwOnError()
      : { data: [] };
    const deletedIds = new Set((deleted ?? []).map((m) => m.id));
    return round.filter((_, i) => found[i] && !deletedIds.has(found[i]!));
  },

  async deleteMatch(matchId: string) {
    const result = await supabase.schema('games').from('match').delete().eq('id', matchId).select('*').throwOnError();
    return result.data;
  },
};
