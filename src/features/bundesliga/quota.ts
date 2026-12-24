// The league's two 70 % rules (Wettkampfordnung 2026/27, page 30): of the different players used in one
// encounter, at least 70 % must be members of the club, and at least 70 % must live in Germany or have
// German citizenship. Someone who plays Open and Mixed counts once. The planner stores the exceptions
// ("external", "legionnaire"), because they are rare.
import { seatIds, type PlayerMap } from './lineup';
import { BOARDS, type Exception, type Lineup, type Player } from './types';

export const REQUIRED_PERCENT = 70;

/** The exceptions a league limits: both in the 1. Bundesliga, only legionnaires in the 2., none below. */
export function limitedExceptions(leagueName: string): Exception[] {
  if (leagueName.startsWith('1. Bundesliga')) return ['external', 'legionnaire'];
  if (leagueName.startsWith('2. Bundesliga')) return ['legionnaire'];
  return [];
}

/** How one encounter's lineup does on one of the rules. */
export interface Quota {
  exception: Exception;
  /** Different players in the lineup. */
  playerCount: number;
  exceptionPlayers: Player[];
  /** How many exceptions are allowed with this many players. */
  maxExceptions: number;
  /** Too many exceptions. Only once every seat is taken: missing players can still fix the share. */
  isBroken: boolean;
}

export function quotaOf(exception: Exception, lineup: Lineup, players: PlayerMap): Quota {
  // A player who is absent by now still has the seat in the stored lineup, but is not in `players`.
  const seated = BOARDS.flatMap((board) => seatIds(lineup[board.id])).filter((id) => players[id]);
  const isComplete = seated.length === BOARDS.length * 2;
  const used = [...new Set(seated)].map((id) => players[id]);
  const exceptionPlayers = used.filter((player) => player.exceptions.includes(exception));
  const maxExceptions = used.length - Math.ceil((used.length * REQUIRED_PERCENT) / 100);
  return {
    exception,
    playerCount: used.length,
    exceptionPlayers,
    maxExceptions,
    isBroken: isComplete && exceptionPlayers.length > maxExceptions,
  };
}
