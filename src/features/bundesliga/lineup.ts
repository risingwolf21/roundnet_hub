// Pure lineup rules for the Bundesliga planner — no React, no IO, fully unit-testable.
import { t } from 'i18next';
import {
  BOARDS,
  type Block,
  type BoardDef,
  type BoardId,
  type BoardSeats,
  type Encounter,
  type Gender,
  type Lineup,
  type MatchDayPlan,
  type Player,
  boardDef,
} from './types';

export type PlayerMap = Record<string, Player>;

export const toPlayerMap = (players: Player[]): PlayerMap =>
  Object.fromEntries(players.map((player) => [player.id, player]));

/** Non-empty, de-duplicated seat ids of a board. */
export const seatIds = (seats: BoardSeats): string[] => seats.filter((id): id is string => !!id);

/** Combined RGX of a board = sum of its players' rgIndex (missing counts as 0). */
export function combinedRgx(seats: BoardSeats, players: PlayerMap): number {
  return seatIds(seats).reduce((sum, id) => sum + (players[id]?.rgIndex ?? 0), 0);
}

export type IssueLevel = 'error' | 'warning';
export interface LineupIssue {
  level: IssueLevel;
  /** Board the issue is about, or null for cross-board (block) issues. */
  board: BoardId | null;
  message: string;
}

const countGender = (ids: string[], players: PlayerMap, gender: Gender) =>
  ids.filter((id) => players[id]?.gender === gender).length;

/**
 * Everything wrong with one encounter's lineup:
 *  - each board needs 2 players (else a warning) who are not the same person;
 *  - composition: mixed = 1 male + 1 female, women = 2 female, open = any 2;
 *  - a player may appear at most once in block A (Open 1/2 + Women) and once in block B (Mixed 1/2);
 *  - internal court order: combined RGX of board 1 must be >= board 2 (Open and Mixed).
 */
export const validateEncounter = (lineup: Lineup, players: PlayerMap): LineupIssue[] => [
  ...BOARDS.flatMap((board) => boardIssues(board, seatIds(lineup[board.id]), players)),
  ...blockIssues('A', lineup, players),
  ...blockIssues('B', lineup, players),
  ...courtOrderIssues(lineup, players),
];

/** A board's own issues: free seats, the same player twice, the wrong genders. */
function boardIssues(board: BoardDef, ids: string[], players: PlayerMap): LineupIssue[] {
  const { id, label, kind } = board;
  if (ids.length < 2) {
    return [{ level: 'warning', board: id, message: t('bundesliga.issues.incomplete', { label }) }];
  }
  const issues: LineupIssue[] = [];
  if (ids[0] === ids[1]) {
    issues.push({ level: 'error', board: id, message: t('bundesliga.issues.duplicate', { label }) });
  }
  const females = countGender(ids, players, 'female');
  const males = countGender(ids, players, 'male');
  if (kind === 'women' && females !== 2) {
    issues.push({ level: 'error', board: id, message: t('bundesliga.issues.womenFemale') });
  }
  if (kind === 'mixed' && (males !== 1 || females !== 1)) {
    issues.push({ level: 'error', board: id, message: t('bundesliga.issues.mixedGender', { label }) });
  }
  return issues;
}

/** Players set for more than one board of a block (its boards are played at the same time). */
function blockIssues(block: Block, lineup: Lineup, players: PlayerMap): LineupIssue[] {
  const boardsOfPlayer: Record<string, string[]> = {};
  for (const board of BOARDS.filter((candidate) => candidate.block === block)) {
    for (const id of seatIds(lineup[board.id])) (boardsOfPlayer[id] ??= []).push(board.label);
  }
  const messageKey = block === 'A' ? 'bundesliga.issues.oneGameOpenWomen' : 'bundesliga.issues.oneGameMixed';
  return Object.entries(boardsOfPlayer)
    .filter(([, labels]) => labels.length > 1)
    .map(([id, labels]) => ({
      level: 'error',
      board: null,
      message: t(messageKey, { name: players[id]?.name ?? id, labels: labels.join(' & ') }),
    }));
}

/** Board 2 of Open or Mixed is stronger than board 1. */
const courtOrderIssues = (lineup: Lineup, players: PlayerMap): LineupIssue[] =>
  ORDERED_PAIRS.filter(([board1, board2]) => orderWrong(lineup, board1, board2, players)).map(([board1, board2]) => ({
    level: 'error',
    board: board2,
    message: t('bundesliga.issues.rgxOrder', { label: boardDef(board1).kind === 'open' ? 'Open' : 'Mixed' }),
  }));

export const hasErrors = (issues: LineupIssue[]): boolean => issues.some((issue) => issue.level === 'error');

/** How many games each player is assigned across the whole match day (summed over encounters). */
export function gameCountsForDay(encounters: Encounter[]): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const { lineup } of encounters) {
    for (const board of BOARDS) {
      for (const id of seatIds(lineup[board.id])) counts[id] = (counts[id] ?? 0) + 1;
    }
  }
  return counts;
}

/**
 * Games each present player would get if every seat of the match day (2 per board) were spread evenly,
 * capped at 2 per encounter (one board per block).
 */
export function fairShare(encounterCount: number, playerCount: number): number {
  if (playerCount === 0) return 0;
  const seatCount = BOARDS.length * 2 * encounterCount;
  return Math.min(2 * encounterCount, seatCount / playerCount);
}

/** Colour for a player's games: below half the fair share = few (error), below it = medium (warning), else a lot (success). */
export function playTimeTone(count: number, share: number): 'error' | 'warning' | 'success' {
  if (count < share / 2) return 'error';
  return count < share ? 'warning' : 'success';
}

/** Validate every encounter of a plan; returns issues keyed by opponent team id. */
export function validatePlan(plan: MatchDayPlan, players: PlayerMap): Record<string, LineupIssue[]> {
  return Object.fromEntries(
    plan.encounters.map(({ opponentTeamId, lineup }) => [opponentTeamId, validateEncounter(lineup, players)])
  );
}

/** Label for a board id (re-exported convenience for UI). */
export const labelOf = (id: BoardId): string => boardDef(id).label;

/** One game a player is set for in a published lineup. */
export interface MyGame {
  opponentTeamId: string;
  board: BoardId;
  /** The other seat of the board, or null while it is free. */
  partnerId: string | null;
}

/** The games `playerId` is set for, per opponent in the given order, boards in BOARDS order. */
export function gamesOfPlayer(
  lineups: Record<string, Partial<Lineup>>,
  opponentIds: string[],
  playerId: string
): MyGame[] {
  const games: MyGame[] = [];
  for (const opponentTeamId of opponentIds) {
    const lineup = lineups[opponentTeamId];
    if (!lineup) continue;
    for (const board of BOARDS) {
      const seats = lineup[board.id] ?? [null, null];
      const mySeat = seats.indexOf(playerId);
      if (mySeat >= 0) games.push({ opponentTeamId, board: board.id, partnerId: seats[1 - mySeat] ?? null });
    }
  }
  return games;
}

/**
 * Players who cannot take a seat of `boardId`, with the board they already play: a player plays at most
 * one board per block (so never both Open or both Mixed) and sits once per board.
 */
export function takenForBoard(lineup: Lineup, boardId: BoardId, seat: 0 | 1): Record<string, string> {
  const taken: Record<string, string> = {};
  const board = boardDef(boardId);
  for (const other of BOARDS.filter((candidate) => candidate.block === board.block && candidate.id !== boardId)) {
    for (const id of seatIds(lineup[other.id])) taken[id] = other.label;
  }
  const partnerId = lineup[boardId][1 - seat];
  if (partnerId) taken[partnerId] = board.label;
  return taken;
}

/** The pairs whose court order can be wrong: board 1 must have the higher combined RGX. */
export const ORDERED_PAIRS = [
  ['open1', 'open2'],
  ['mixed1', 'mixed2'],
] as const;

/** Board 2 is full and has a higher combined RGX than full board 1, so the two should be swapped. */
export function orderWrong(lineup: Lineup, board1: BoardId, board2: BoardId, players: PlayerMap): boolean {
  return (
    seatIds(lineup[board1]).length === 2 &&
    seatIds(lineup[board2]).length === 2 &&
    combinedRgx(lineup[board1], players) < combinedRgx(lineup[board2], players)
  );
}

/** The lineup with the pairs of two boards exchanged. */
export const swapBoards = (lineup: Lineup, board1: BoardId, board2: BoardId): Lineup => ({
  ...lineup,
  [board1]: lineup[board2],
  [board2]: lineup[board1],
});

/** Same opponents with the same seats on every board (key order does not matter; missing = free). */
export function sameLineups(a: Record<string, Partial<Lineup>>, b: Record<string, Partial<Lineup>>): boolean {
  const opponentIds = Object.keys(a);
  if (opponentIds.length !== Object.keys(b).length) return false;
  return opponentIds.every((id) => !!b[id] && BOARDS.every((board) => sameSeats(a[id][board.id], b[id][board.id])));
}

const sameSeats = (a: BoardSeats | undefined, b: BoardSeats | undefined): boolean =>
  (a?.[0] ?? null) === (b?.[0] ?? null) && (a?.[1] ?? null) === (b?.[1] ?? null);
