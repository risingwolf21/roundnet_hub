import { describe, expect, test } from 'vitest';
import { toPlayerMap } from '@/features/bundesliga/lineup';
import { limitedExceptions, quotaOf } from '@/features/bundesliga/quota';
import { BOARDS, emptyLineup, type Lineup, type Player } from '@/features/bundesliga/types';

const player = (id: string, exceptions: Player['exceptions'] = []): Player => ({
  id,
  name: id,
  gender: 'male',
  rgIndex: 1000,
  exceptions,
  teamId: 'own',
});

/** A full lineup of `playerCount` different players (the first ones play twice), `externalCount` of them external. */
const fullLineup = (playerCount: number, externalCount: number) => {
  const players = Array.from({ length: playerCount }, (_, i) => player(`p${i}`, i < externalCount ? ['external'] : []));
  const seat = (index: number) => players[index % playerCount].id;
  const lineup = Object.fromEntries(
    BOARDS.map((board, index) => [board.id, [seat(index * 2), seat(index * 2 + 1)]])
  ) as Lineup;
  return quotaOf('external', lineup, toPlayerMap(players));
};

describe('quotaOf', () => {
  // The table of the Wettkampfordnung 2026/27, page 30.
  test.each([
    [6, 1],
    [7, 2],
    [8, 2],
    [9, 2],
    [10, 3],
  ])('%i different players may include %i external ones', (playerCount, allowed) => {
    expect(fullLineup(playerCount, allowed)).toMatchObject({ playerCount, maxExceptions: allowed, isBroken: false });
    expect(fullLineup(playerCount, allowed + 1).isBroken).toBe(true);
  });

  test('an unfinished lineup is counted but not broken yet', () => {
    const lineup: Lineup = { ...emptyLineup(), open1: ['a', 'b'] };
    const quota = quotaOf('external', lineup, toPlayerMap([player('a', ['external']), player('b', ['legionnaire'])]));
    expect(quota).toMatchObject({ playerCount: 2, isBroken: false });
    expect(quota.exceptionPlayers.map(({ id }) => id)).toEqual(['a']);
  });

  test('an absent player who still has a seat does not count', () => {
    const lineup: Lineup = { ...emptyLineup(), open1: ['a', 'absent'] };
    expect(quotaOf('external', lineup, toPlayerMap([player('a')])).playerCount).toBe(1);
  });
});

test('which league limits what', () => {
  expect(limitedExceptions('1. Bundesliga')).toEqual(['external', 'legionnaire']);
  expect(limitedExceptions('2. Bundesliga')).toEqual(['legionnaire']);
  expect(limitedExceptions('3. Liga')).toEqual([]);
  expect(limitedExceptions('Regionalliga')).toEqual([]);
});
