import { describe, expect, test } from 'vitest';
import {
  generateRound,
  historyStats,
  Match,
  matchStats,
  pairKey,
  roundsFromGames,
  validOpponents,
  type GenPlayer,
} from '@/features/events/dialogs/constellationGenerator';

const players = (n: number, women = 0): GenPlayer[] =>
  Array.from({ length: n }, (_, i) => ({ id: `p${i}`, rating: 800 + ((i * 137) % 700), gender: i < women ? 'w' : 'm' }));

const ids = (m: Match[]) => m.flat(2);

/** Plays `rounds` rounds like a trainer would: sat-out players must play the next round. */
const simulate = (ps: GenPlayer[], rounds: number, level: 'homogeneous' | 'mixed') => {
  const history: Match[][] = [];
  const benches: string[][] = [];
  for (let r = 0; r < rounds; r++) {
    const draw = generateRound({ players: ps, level, history, mustPlay: benches[r - 1] ?? [] });
    history.push(draw.matches);
    benches.push(draw.bench);
  }
  return { history, benches };
};

describe('generateRound', () => {
  test('every player is either in exactly one match or on the bench', () => {
    const ps = players(14);
    const draw = generateRound({ players: ps, level: 'mixed' });
    expect(draw.matches).toHaveLength(3);
    expect(draw.bench).toHaveLength(2);
    expect([...ids(draw.matches), ...draw.bench].sort()).toEqual(ps.map((p) => p.id).sort());
  });

  test('fewer than four players gives no match', () => {
    const draw = generateRound({ players: players(3), level: 'mixed' });
    expect(draw.matches).toEqual([]);
    expect(draw.bench.sort()).toEqual(['p0', 'p1', 'p2']);
  });

  test('rotates partners: hardly any team repeats over five rounds', () => {
    for (const level of ['homogeneous', 'mixed'] as const) {
      let repeats = 0;
      let total = 0;
      for (let i = 0; i < 10; i++) {
        const { history } = simulate(players(16), 5, level);
        const teams = history.flat().flatMap(([a, b]) => [pairKey(...a), pairKey(...b)]);
        repeats += teams.length - new Set(teams).size;
        total += teams.length;
      }
      expect(repeats / total, level).toBeLessThan(0.03);
    }
  });

  test('players who sat out play next round, and sit-outs rotate', () => {
    for (const level of ['homogeneous', 'mixed'] as const) {
      const { history, benches } = simulate(players(13), 6, level);
      for (let r = 1; r < 6; r++) {
        const played = new Set(ids(history[r]));
        benches[r - 1].forEach((id) => expect(played.has(id), `${level} round ${r + 1}`).toBe(true));
      }
      const satOut = benches.flat();
      expect(new Set(satOut).size, level).toBe(satOut.length);
    }
  });

  test('a net limit plays at most that many matches, pinned ones included', () => {
    const ps = players(14);
    const draw = generateRound({ players: ps, level: 'mixed', maxCourts: 2 });
    expect(draw.matches).toHaveLength(2);
    expect(draw.bench).toHaveLength(6);
    expect([...ids(draw.matches), ...draw.bench].sort()).toEqual(ps.map((p) => p.id).sort());

    const pinned: Match[] = [[['p0', 'p1'], ['p2', 'p3']]];
    const withPin = generateRound({ players: ps, level: 'mixed', maxCourts: 2, pinned });
    expect(withPin.matches).toHaveLength(2);
    expect(withPin.matches[0]).toEqual(pinned[0]);
    expect(withPin.bench).toHaveLength(6);

    // More nets than players need changes nothing.
    expect(generateRound({ players: ps, level: 'mixed', maxCourts: 10 }).bench).toHaveLength(2);
  });

  test('with a net limit, players who sat out play next round', () => {
    const ps = players(12);
    let history: Match[][] = [];
    let bench: string[] = [];
    for (let r = 0; r < 3; r++) {
      const draw = generateRound({ players: ps, level: 'homogeneous', history, mustPlay: bench, maxCourts: 2 });
      const played = new Set(ids(draw.matches));
      bench.forEach((id) => expect(played.has(id), `round ${r + 1}`).toBe(true));
      history = [...history, draw.matches];
      bench = draw.bench;
    }
    // 12 players on 2 nets: everyone has played exactly twice after three rounds.
    const games = historyStats(history).games;
    ps.forEach((p) => expect(games.get(p.id)).toBe(2));
  });

  test('homogeneous puts similar ratings into one match, mixed spreads them', () => {
    const ps = players(16);
    const rating = (id: string) => ps.find((p) => p.id === id)!.rating;
    const spread = (m: Match) => Math.max(...m.flat().map(rating)) - Math.min(...m.flat().map(rating));
    const avgSpread = (level: 'homogeneous' | 'mixed') => {
      let sum = 0;
      for (let i = 0; i < 20; i++) sum += generateRound({ players: ps, level }).matches.reduce((s, m) => s + spread(m), 0);
      return sum / 20;
    };
    expect(avgSpread('homogeneous')).toBeLessThan(avgSpread('mixed') * 0.6);
  });

  test('teams within a match stay roughly even', () => {
    const ps = players(16);
    const rating = (id: string) => ps.find((p) => p.id === id)!.rating;
    for (const level of ['homogeneous', 'mixed'] as const) {
      generateRound({ players: ps, level }).matches.forEach((m) => expect(matchStats(m, rating).delta).toBeLessThan(120));
    }
  });

  test('draws differ between generations', () => {
    const ps = players(16);
    const draws = new Set(Array.from({ length: 5 }, () => JSON.stringify(generateRound({ players: ps, level: 'homogeneous' }).matches)));
    expect(draws.size).toBeGreaterThan(1);
  });

  test('keeps fixed teams together and pinned matches unchanged', () => {
    const ps = players(13);
    const pinned: Match[] = [[['p0', 'p1'], ['p2', 'p3']]];
    for (let i = 0; i < 20; i++) {
      const draw = generateRound({ players: ps, level: 'mixed', fixedTeams: [['p4', 'p9']], pinned });
      expect(draw.matches[0]).toEqual(pinned[0]);
      const together = draw.bench.includes('p4')
        ? draw.bench.includes('p9')
        : draw.matches.some((m) => m.some((t) => t.includes('p4') && t.includes('p9')));
      expect(together).toBe(true);
    }
  });

  const sameMatch = (draw: { matches: Match[] }, x: string, y: string) => draw.matches.find((m) => m.flat().includes(x) && m.flat().includes(y));
  const sameTeam = (m: Match, x: string, y: string) => m.some((t) => t.includes(x) && t.includes(y));
  const everyone = (draw: { matches: Match[]; bench: string[] }) => [...ids(draw.matches), ...draw.bench].sort();

  test('fixed opponents play in the same match on opposite teams, or sit out together', () => {
    for (const level of ['homogeneous', 'mixed'] as const) {
      const ps = players(13);
      const { history } = simulate(ps, 1, level);
      for (let i = 0; i < 30; i++) {
        const draw = generateRound({ players: ps, level, history, fixedOpponents: [['p0', 'p12'], ['p3', 'p5']] });
        expect(everyone(draw)).toEqual(ps.map((p) => p.id).sort());
        for (const [x, y] of [['p0', 'p12'], ['p3', 'p5']]) {
          if (draw.bench.includes(x)) {
            expect(draw.bench).toContain(y);
            continue;
          }
          const m = sameMatch(draw, x, y);
          expect(m, `${level}: ${x} vs ${y}`).toBeDefined();
          expect(sameTeam(m!, x, y)).toBe(false);
        }
      }
    }
  });

  test('fixed opponents work together with fixed teams', () => {
    const ps = players(12);
    for (let i = 0; i < 30; i++) {
      const draw = generateRound({ players: ps, level: 'mixed', fixedTeams: [['p0', 'p1']], fixedOpponents: [['p0', 'p7']] });
      expect(draw.bench).toEqual([]);
      const m = sameMatch(draw, 'p0', 'p7')!;
      expect(m.flat()).toContain('p1');
      expect(sameTeam(m, 'p0', 'p1')).toBe(true);
      expect(sameTeam(m, 'p0', 'p7')).toBe(false);
    }
  });

  test('fixed groups that cannot fill the matches are broken up, nobody gets lost', () => {
    // Groups of three, three and two cannot fill two matches: one is broken up instead of losing players.
    const ps = players(8);
    const draw = generateRound({
      players: ps,
      level: 'mixed',
      fixedTeams: [['p0', 'p1'], ['p3', 'p4'], ['p6', 'p7']],
      fixedOpponents: [['p0', 'p2'], ['p3', 'p5']],
    });
    expect(everyone(draw)).toEqual(ps.map((p) => p.id).sort());
    expect(draw.matches).toHaveLength(2);
  });

  test('validOpponents drops impossible pairs', () => {
    const teams: [string, string][] = [['a', 'b'], ['c', 'd']];
    expect(validOpponents(teams, [['a', 'b']])).toEqual([]);
    expect(validOpponents([], [['a', 'b'], ['a', 'c']])).toEqual([['a', 'b']]);
    expect(validOpponents([], [['a', 'a']])).toEqual([]);
    // a+b vs c+d is one match; e would make five.
    expect(validOpponents(teams, [['a', 'c'], ['b', 'e']])).toEqual([['a', 'c']]);
    expect(validOpponents(teams, [['a', 'c'], ['b', 'd']])).toEqual([['a', 'c'], ['b', 'd']]);
    expect(validOpponents([], [['a', 'b']], new Set(['a']))).toEqual([]);
  });

  test('mixed teams pair one woman with one man when possible', () => {
    const ps = players(16, 8);
    const draw = generateRound({ players: ps, level: 'homogeneous', genderMode: 'mixed' });
    draw.matches.forEach((m) => m.forEach((t) => expect(t.filter((id) => Number(id.slice(1)) < 8)).toHaveLength(1)));
  });

  test('separate keeps women and men apart when possible', () => {
    const ps = players(16, 8);
    const draw = generateRound({ players: ps, level: 'mixed', genderMode: 'separate' });
    draw.matches.forEach((m) => {
      const women = m.flat().filter((id) => Number(id.slice(1)) < 8).length;
      expect([0, 4]).toContain(women);
    });
  });
});

describe('historyStats', () => {
  test('counts games, partners and opponents', () => {
    const s = historyStats([[[['a', 'b'], ['c', 'd']]], [[['a', 'c'], ['b', 'd']]]]);
    expect(s.games.get('a')).toBe(2);
    expect(s.partners.get(pairKey('a', 'b'))).toBe(1);
    expect(s.lastPartners.has(pairKey('a', 'c'))).toBe(true);
    expect(s.opponents.get(pairKey('a', 'd'))).toBe(2);
  });
});

describe('roundsFromGames', () => {
  test('groups games saved close together into one round', () => {
    const m = (at: string): { created_at: string; teams: Match } => ({ created_at: at, teams: [['a', 'b'], ['c', 'd']] });
    const rounds = roundsFromGames([
      m('2026-12-01T18:20:00Z'),
      m('2026-12-01T18:00:00Z'),
      m('2026-12-01T18:00:03Z'),
      m('2026-12-01T18:20:01Z'),
      m('2026-12-01T18:40:00Z'),
    ]);
    expect(rounds.map((r) => r.length)).toEqual([2, 2, 1]);
  });
});
