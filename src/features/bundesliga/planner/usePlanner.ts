import { useGrants } from '@/features/auth/GrantsContext';
import { useProfile } from '@/tanstack/user';
import { useEffect } from 'react';
import { fairShare, gameCountsForDay, hasErrors, toPlayerMap, validateEncounter } from '../lineup';
import { playerzoneId } from '../playerzone';
import { limitedExceptions, quotaOf, type Quota } from '../quota';
import type { ScrapedPlayer } from '../repository';
import { lineupKey, usePlannerState } from '../store';
import type { PlannerMatchDay } from '../teamView';
import { emptyLineup, type Exception, type Gender, type Lineup, type Opponent, type Player } from '../types';
import { useLeagueData, useRosters } from '../useBundesliga';

/** The match day id of a plan whose opponents were picked by hand. */
const MANUAL = 'manual';
const manualMatchDay = { matchDayId: MANUAL, matchDayName: 'Manuell' };

/**
 * The planner's data and actions. The plan itself (team, opponents, who is absent, lineups) lives on
 * this device (`store.ts`); teams, match days and rosters come from the league.
 */
export function usePlanner() {
  const { user } = useGrants();
  const { data: profile } = useProfile(user.id);
  const [plan, patch] = usePlannerState();
  const { ownTeamId, opponentIds } = plan;

  const { data: league, isLoading, isError, error } = useLeagueData(plan.leagueId);
  const teams = league?.teams ?? [];
  const matchDays = league?.matchDays;

  // My team's roster for the lineup, and those of the match day's teams to find out which one is mine.
  const matchDayTeamIds = (matchDays ?? []).flatMap((matchDay) => matchDay.teams.map((team) => team.teamId));
  const { data: rosters = {}, isLoading: rostersLoading } = useRosters(
    league?.leagueDbId,
    ownTeamId ? [ownTeamId, ...matchDayTeamIds] : matchDayTeamIds
  );

  // My RG ID is in one of those rosters: choose that team and its opponents for me.
  const detectedTeamId = teamOfPlayer(rosters, playerzoneId(profile?.player?.rg_id));
  useEffect(() => {
    if (detectedTeamId && !ownTeamId) patch({ ownTeamId: detectedTeamId, ...opponentsOf(detectedTeamId, matchDays) });
  }, [detectedTeamId, ownTeamId, matchDays, patch]);

  /** The marks that matter in this league (its 70 % rules). */
  const exceptions = limitedExceptions(league?.leagueName ?? '');

  const absentIds = (ownTeamId && plan.absentByTeam[ownTeamId]) || [];
  const squad: SquadPlayer[] = ((ownTeamId && rosters[ownTeamId]) || [])
    .map((player) => ({
      id: player.id,
      name: player.name,
      gender: plan.genderOverrides[player.id] ?? player.gender,
      rgIndex: player.rgIndex,
      avatarUrl: player.avatarUrl,
      exceptions: exceptions.filter((exception) => plan.exceptionIds[exception].includes(player.id)),
      teamId: ownTeamId!,
      present: !absentIds.includes(player.id),
    }))
    .sort((a, b) => (b.rgIndex ?? 0) - (a.rgIndex ?? 0));
  const presentPlayers = squad.filter((player) => player.present);
  const playerMap = toPlayerMap(presentPlayers);

  const encounters: PlannedEncounter[] = opponentIds.map((opponentId) => {
    const team = teams.find((candidate) => candidate.teamId === opponentId);
    const lineup = (ownTeamId && plan.lineups[lineupKey(plan.leagueId, ownTeamId, opponentId)]) || emptyLineup();
    const issues = validateEncounter(lineup, playerMap);
    const quotas = exceptions.map((exception) => quotaOf(exception, lineup, playerMap));
    return {
      opponentTeamId: opponentId,
      opponent: { id: opponentId, name: team?.name ?? opponentId, logoUrl: team?.logoUrl ?? null },
      lineup,
      issues,
      quotas,
      isFaulty: hasErrors(issues) || quotas.some((quota) => quota.isBroken),
    };
  });

  const chooseLeague = (leagueId: string) =>
    patch({ leagueId, ownTeamId: null, matchDayId: null, matchDayName: null, opponentIds: [] });

  const chooseOwnTeam = (teamId: string) => patch({ ownTeamId: teamId, ...opponentsOf(teamId, matchDays) });

  const toggleOpponent = (teamId: string) =>
    patch((current) => ({ ...manualMatchDay, opponentIds: toggled(current.opponentIds, teamId) }));

  const setGender = (playerId: string, gender: Gender) =>
    patch((current) => ({ genderOverrides: { ...current.genderOverrides, [playerId]: gender } }));

  const toggleException = (playerId: string, exception: Exception) =>
    patch((current) => ({
      exceptionIds: { ...current.exceptionIds, [exception]: toggled(current.exceptionIds[exception], playerId) },
    }));

  const togglePresent = (playerId: string) =>
    patch((current) => {
      if (!current.ownTeamId) return {};
      const absent = current.absentByTeam[current.ownTeamId] ?? [];
      return { absentByTeam: { ...current.absentByTeam, [current.ownTeamId]: toggled(absent, playerId) } };
    });

  const setLineup = (opponentId: string, lineup: Lineup) =>
    patch((current) => ({
      lineups: { ...current.lineups, [lineupKey(current.leagueId, current.ownTeamId!, opponentId)]: lineup },
    }));

  return {
    isLoading,
    isError,
    error,
    rostersLoading,
    leagueId: plan.leagueId,
    leagueDbId: league?.leagueDbId ?? null,
    leagues: league?.leagues ?? [],
    teams,
    ownTeamId,
    ownTeam: teams.find((team) => team.teamId === ownTeamId) ?? null,
    matchDayName: plan.matchDayName,
    isManualMatchDay: plan.matchDayId === MANUAL,
    /** The match-day group to publish for; null while the opponents are picked by hand. */
    groupId: plan.matchDayId === MANUAL ? null : plan.matchDayId,
    exceptions,
    squad,
    presentPlayers,
    encounters,
    /** Player id → number of games on this match day. */
    gameCounts: gameCountsForDay(encounters),
    gamesShare: fairShare(encounters.length, presentPlayers.length),
    faultyEncounterCount: encounters.filter((encounter) => encounter.isFaulty).length,
    chooseLeague,
    chooseOwnTeam,
    toggleOpponent,
    setGender,
    toggleException,
    togglePresent,
    setLineup,
  };
}

export type Planner = ReturnType<typeof usePlanner>;

/** A player of my team, and whether they are there on the match day. */
export type SquadPlayer = Player & { present: boolean };

/** An opponent of the match day with our lineup against them and what is wrong with it. */
export interface PlannedEncounter {
  opponentTeamId: string;
  opponent: Opponent;
  lineup: Lineup;
  issues: ReturnType<typeof validateEncounter>;
  /** One per 70 % rule of the league. */
  quotas: Quota[];
  /** Breaks a rule. */
  isFaulty: boolean;
}

/** The team whose roster lists the player. */
const teamOfPlayer = (rosters: Record<string, ScrapedPlayer[]>, playerId: string | null): string | null =>
  Object.keys(rosters).find((teamId) => rosters[teamId].some((player) => player.id === playerId)) ?? null;

/** The team's match day and opponents; a team without a match day starts with none, to pick by hand. */
const opponentsOf = (teamId: string, matchDays: PlannerMatchDay[] = []) => {
  const matchDay = matchDays.find((candidate) => candidate.teams.some((team) => team.teamId === teamId));
  if (!matchDay) return { ...manualMatchDay, opponentIds: [] };
  return {
    matchDayId: matchDay.id,
    matchDayName: [matchDay.name, matchDay.city, matchDay.date].filter(Boolean).join(' · '),
    opponentIds: matchDay.teams.map((team) => team.teamId).filter((id) => id !== teamId),
  };
};

const toggled = (ids: string[], id: string): string[] =>
  ids.includes(id) ? ids.filter((other) => other !== id) : [...ids, id];
