import { describe, expect, it } from 'vitest';
import {
  combinedRgx,
  fairShare,
  gameCountsForDay,
  gamesOfPlayer,
  hasErrors,
  orderWrong,
  playTimeTone,
  sameLineups,
  swapBoards,
  takenForBoard,
  toPlayerMap,
  validateEncounter,
} from '@/features/bundesliga/lineup';
import { emptyLineup, type Lineup, type Player } from '@/features/bundesliga/types';

const P = (id: string, gender: Player['gender'], rgIndex: number | null): Player => ({
  id,
  name: id,
  gender,
  rgIndex,
  exceptions: [],
  teamId: 'own',
});

const players = toPlayerMap([
  P('m1', 'male', 1200),
  P('m2', 'male', 1100),
  P('m3', 'male', 1000),
  P('m4', 'male', 900),
  P('w1', 'female', 1150),
  P('w2', 'female', 1050),
  P('w3', 'female', 950),
  P('w4', 'female', 850),
]);

// A fully valid, well-ordered lineup.
const validLineup = (): Lineup => ({
  open1: ['m1', 'm2'], // 2300
  open2: ['m3', 'm4'], // 1900  -> open1 >= open2 ✓
  women: ['w1', 'w2'],
  mixed1: ['m1', 'w3'], // m1 also in open1: open1 is block A, mixed1 is block B -> allowed
  mixed2: ['m3', 'w4'], // 1850 -> but mixed1 = 1200+950=2150 >= mixed2 1000+850=1850 ✓
});

describe('combinedRgx', () => {
  it('sums the two seats, treating missing rgx as 0', () => {
    expect(combinedRgx(['m1', 'm2'], players)).toBe(2300);
    expect(combinedRgx(['m1', null], players)).toBe(1200);
    expect(combinedRgx([null, null], players)).toBe(0);
  });
});

describe('validateEncounter', () => {
  it('accepts a correct, well-ordered lineup', () => {
    const issues = validateEncounter(validLineup(), players);
    expect(hasErrors(issues)).toBe(false);
  });

  it('flags mixed that is not 1 male + 1 female', () => {
    const l = validLineup();
    l.mixed1 = ['m1', 'm2'];
    const issues = validateEncounter(l, players);
    expect(issues.some((i) => i.board === 'mixed1' && i.level === 'error')).toBe(true);
  });

  it('flags women that is not two women', () => {
    const l = validLineup();
    l.women = ['m1', 'w1'];
    expect(validateEncounter(l, players).some((i) => i.board === 'women' && i.level === 'error')).toBe(true);
  });

  it('flags board 1 weaker than board 2 (open)', () => {
    const l = validLineup();
    l.open1 = ['m3', 'm4']; // 1900
    l.open2 = ['m1', 'm2']; // 2300 -> open1 < open2
    expect(validateEncounter(l, players).some((i) => i.board === 'open2' && i.level === 'error')).toBe(true);
  });

  it('flags a player used twice in the same block (open1 + women)', () => {
    const l = validLineup();
    l.women = ['w1', 'm1']; // m1 is in open1 (block A) and now women (block A)
    // (also makes women invalid, but we assert the block clash specifically)
    const issues = validateEncounter(l, players);
    expect(issues.some((i) => i.board === null && i.level === 'error' && /nur ein Spiel/.test(i.message))).toBe(true);
  });

  it('allows a player across blocks (open1 + mixed1)', () => {
    // validLineup already has m1 in open1 and mixed1 -> no block clash
    const issues = validateEncounter(validLineup(), players);
    expect(issues.some((i) => i.board === null)).toBe(false);
  });

  it('warns on an incomplete board', () => {
    const l = emptyLineup();
    l.open1 = ['m1', null];
    expect(validateEncounter(l, players).some((i) => i.board === 'open1' && i.level === 'warning')).toBe(true);
  });
});

describe('gameCountsForDay', () => {
  it('sums a player across all encounters', () => {
    const enc = [
      { opponentTeamId: 'A', lineup: validLineup() },
      { opponentTeamId: 'B', lineup: validLineup() },
    ];
    const counts = gameCountsForDay(enc);
    // m1 plays open1 + mixed1 in each of the 2 encounters -> 4
    expect(counts['m1']).toBe(4);
    // w1 plays women in each -> 2
    expect(counts['w1']).toBe(2);
  });
});

describe('fairShare / playTimeTone', () => {
  it('spreads all seats over the present players, at most 2 per encounter', () => {
    expect(fairShare(3, 8)).toBe(3.75); // 30 seats / 8 players
    expect(fairShare(1, 2)).toBe(2); // 5 boards but one board per block
    expect(fairShare(2, 0)).toBe(0);
  });

  it('is red below half the share, orange below it, green from it', () => {
    expect(playTimeTone(0, 2)).toBe('error');
    expect(playTimeTone(1, 2)).toBe('warning');
    expect(playTimeTone(2, 2)).toBe('success');
    expect(playTimeTone(1, 3.75)).toBe('error');
    expect(playTimeTone(3, 3.75)).toBe('warning');
    expect(playTimeTone(4, 3.75)).toBe('success');
  });
});

describe('gamesOfPlayer', () => {
  const lineups = {
    b: { ...emptyLineup(), open1: ['me', 'm2'] as [string, string], mixed2: ['w1', 'me'] as [string, string] },
    c: { ...emptyLineup(), open2: ['me', null] as [string, null] },
    d: { ...emptyLineup(), women: ['w1', 'w2'] as [string, string] },
  };

  it('lists my boards with my partner, per opponent in the given order', () => {
    expect(gamesOfPlayer(lineups, ['c', 'b', 'd'], 'me')).toEqual([
      { opponentTeamId: 'c', board: 'open2', partnerId: null },
      { opponentTeamId: 'b', board: 'open1', partnerId: 'm2' },
      { opponentTeamId: 'b', board: 'mixed2', partnerId: 'w1' },
    ]);
  });

  it('skips opponents without a lineup and boards missing from an old lineup', () => {
    expect(gamesOfPlayer({ b: { open1: ['me', 'm2'] } }, ['x', 'b'], 'me')).toEqual([
      { opponentTeamId: 'b', board: 'open1', partnerId: 'm2' },
    ]);
  });

  it('is empty for a player not in the lineup', () => {
    expect(gamesOfPlayer(lineups, ['b', 'c', 'd'], 'nobody')).toEqual([]);
  });
});

describe('takenForBoard', () => {
  it('blocks the other Open board and Women for an Open seat, not the Mixed boards', () => {
    const l: Lineup = { ...emptyLineup(), open1: ['m1', 'm2'], women: ['w1', null], mixed1: ['m3', 'w2'] };
    expect(takenForBoard(l, 'open2', 0)).toEqual({ m1: 'Open 1', m2: 'Open 1', w1: 'Women' });
  });

  it('blocks the other Mixed board and the other seat of the same board', () => {
    const l: Lineup = { ...emptyLineup(), open1: ['m1', 'm2'], mixed1: ['m3', 'w2'], mixed2: ['m4', null] };
    expect(takenForBoard(l, 'mixed2', 1)).toEqual({ m3: 'Mixed 1', w2: 'Mixed 1', m4: 'Mixed 2' });
  });
});

describe('orderWrong / swapBoards', () => {
  it('flags board 2 stronger than board 1 and swapping fixes it', () => {
    const l: Lineup = { ...validLineup(), open1: ['m3', 'm4'], open2: ['m1', 'm2'] };
    expect(orderWrong(l, 'open1', 'open2', players)).toBe(true);
    const swapped = swapBoards(l, 'open1', 'open2');
    expect(swapped.open1).toEqual(['m1', 'm2']);
    expect(swapped.open2).toEqual(['m3', 'm4']);
    expect(orderWrong(swapped, 'open1', 'open2', players)).toBe(false);
    expect(validateEncounter(swapped, players).filter((i) => i.level === 'error')).toEqual([]);
  });

  it('does not flag boards that are not full', () => {
    const l: Lineup = { ...emptyLineup(), open1: ['m4', null], open2: ['m1', 'm2'] };
    expect(orderWrong(l, 'open1', 'open2', players)).toBe(false);
  });
});

describe('sameLineups', () => {
  const a = { b: validLineup(), c: emptyLineup() };
  it('ignores the order of opponents and boards', () => {
    const { open1, ...rest } = validLineup();
    expect(sameLineups(a, { c: emptyLineup(), b: { ...rest, open1 } })).toBe(true);
  });
  it('sees a changed seat, a missing opponent and an extra one', () => {
    expect(sameLineups(a, { b: { ...validLineup(), open2: ['m3', 'w4'] }, c: emptyLineup() })).toBe(false);
    expect(sameLineups(a, { b: validLineup() })).toBe(false);
    expect(sameLineups(a, { b: validLineup(), d: emptyLineup() })).toBe(false);
  });
});
