// Pure lineup rules for the Bundesliga planner — no React, no IO, fully unit-testable.
import { t } from 'i18next';
import {
  BOARDS,
  type BoardId,
  type BoardSeats,
  type Encounter,
  type Lineup,
  type MatchDayPlan,
  type Player,
  boardDef,
} from './types';

export type PlayerMap = Record<string, Player>;

export const toPlayerMap = (players: Player[]): PlayerMap => Object.fromEntries(players.map((p) => [p.id, p]));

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

const femaleCount = (ids: string[], players: PlayerMap) => ids.filter((id) => players[id]?.gender === 'female').length;
const maleCount = (ids: string[], players: PlayerMap) => ids.filter((id) => players[id]?.gender === 'male').length;

/**
 * Validate one encounter's lineup:
 *  - each board must have 2 seats filled (else a warning);
 *  - composition: mixed = 1 male + 1 female, women = 2 female, open = any 2;
 *  - a player may appear at most once in block A (Open 1/2 + Women) and once in block B (Mixed 1/2);
 *  - internal court order: combined RGX of board 1 must be >= board 2 (Open and Mixed).
 */
export function validateEncounter(lineup: Lineup, players: PlayerMap): LineupIssue[] {
  const issues: LineupIssue[] = [];

  // Per-board: fill + composition.
  for (const def of BOARDS) {
    const ids = seatIds(lineup[def.id]);
    if (ids.length < 2) {
      issues.push({
        level: 'warning',
        board: def.id,
        message: t('bundesliga.issues.incomplete', { label: def.label }),
      });
      // still run composition checks on what is there, but only flag hard errors when full
    }
    if (new Set(ids).size !== ids.length) {
      issues.push({ level: 'error', board: def.id, message: t('bundesliga.issues.duplicate', { label: def.label }) });
    }
    if (ids.length === 2) {
      if (def.kind === 'women' && femaleCount(ids, players) !== 2) {
        issues.push({ level: 'error', board: def.id, message: t('bundesliga.issues.womenFemale') });
      }
      if (def.kind === 'mixed' && !(maleCount(ids, players) === 1 && femaleCount(ids, players) === 1)) {
        issues.push({
          level: 'error',
          board: def.id,
          message: t('bundesliga.issues.mixedGender', { label: def.label }),
        });
      }
    }
  }

  // Block eligibility: a player may play at most one board per block.
  for (const block of ['A', 'B'] as const) {
    const usage: Record<string, string[]> = {};
    for (const def of BOARDS.filter((b) => b.block === block)) {
      for (const id of seatIds(lineup[def.id])) (usage[id] ??= []).push(def.label);
    }
    for (const [id, labels] of Object.entries(usage)) {
      if (labels.length > 1) {
        const name = players[id]?.name ?? id;
        issues.push({
          level: 'error',
          board: null,
          message: t(block === 'A' ? 'bundesliga.issues.oneGameOpenWomen' : 'bundesliga.issues.oneGameMixed', {
            name,
            labels: labels.join(' & '),
          }),
        });
      }
    }
  }

  // Internal court order (board 1 combined RGX >= board 2) for Open and Mixed.
  for (const [b1, b2] of ORDERED_PAIRS) {
    if (orderWrong(lineup, b1, b2, players)) {
      issues.push({
        level: 'error',
        board: b2,
        message: t('bundesliga.issues.rgxOrder', { label: boardDef(b1).kind === 'open' ? 'Open' : 'Mixed' }),
      });
    }
  }

  return issues;
}

export const hasErrors = (issues: LineupIssue[]): boolean => issues.some((i) => i.level === 'error');

/** How many games each player is assigned across the whole match day (summed over encounters). */
export function gameCountsForDay(encounters: Encounter[]): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const enc of encounters) {
    for (const def of BOARDS) {
      for (const id of seatIds(enc.lineup[def.id])) counts[id] = (counts[id] ?? 0) + 1;
    }
  }
  return counts;
}

/**
 * Games each present player would get if every seat of the match day (2 per board) were spread evenly,
 * capped at 2 per encounter (one board per block).
 */
export const fairShare = (encounterCount: number, playerCount: number): number =>
  playerCount ? Math.min(2 * encounterCount, (BOARDS.length * 2 * encounterCount) / playerCount) : 0;

/** Colour for a player's games: below half the fair share = few (error), below it = medium (warning), else a lot (success). */
export function playTimeTone(count: number, share: number): 'error' | 'warning' | 'success' {
  if (count < share / 2) return 'error';
  return count < share ? 'warning' : 'success';
}

/** Validate every encounter of a plan; returns issues keyed by opponent team id. */
export function validatePlan(plan: MatchDayPlan, players: PlayerMap): Record<string, LineupIssue[]> {
  return Object.fromEntries(plan.encounters.map((e) => [e.opponentTeamId, validateEncounter(e.lineup, players)]));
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
    for (const def of BOARDS) {
      const seats = lineup[def.id] ?? [null, null];
      const i = seats.indexOf(playerId);
      if (i >= 0) games.push({ opponentTeamId, board: def.id, partnerId: seats[1 - i] ?? null });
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
  const block = boardDef(boardId).block;
  for (const def of BOARDS.filter((b) => b.block === block && b.id !== boardId)) {
    for (const id of seatIds(lineup[def.id])) taken[id] = def.label;
  }
  const other = lineup[boardId][1 - seat];
  if (other) taken[other] = boardDef(boardId).label;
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
export const swapBoards = (lineup: Lineup, a: BoardId, b: BoardId): Lineup => ({
  ...lineup,
  [a]: lineup[b],
  [b]: lineup[a],
});

/** Same opponents with the same seats on every board (key order does not matter; missing = free). */
export function sameLineups(a: Record<string, Partial<Lineup>>, b: Record<string, Partial<Lineup>>): boolean {
  const keys = Object.keys(a);
  if (keys.length !== Object.keys(b).length) return false;
  return keys.every(
    (k) =>
      !!b[k] &&
      BOARDS.every((def) => {
        const x = a[k][def.id] ?? [null, null];
        const y = b[k]?.[def.id] ?? [null, null];
        return (x[0] ?? null) === (y[0] ?? null) && (x[1] ?? null) === (y[1] ?? null);
      })
  );
}
