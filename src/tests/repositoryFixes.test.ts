import { beforeEach, describe, expect, test, vi } from 'vitest';
import { op, opNames, opsNamed, supabaseMock } from './helpers/supabaseMock';

vi.mock('@/lib/supabase', async () => (await import('./helpers/supabaseMock')).supabaseModule);

import { AdminDrinksRepository } from '@/repository/AdminDrinksRepository';
import { AdminUsersRepository } from '@/repository/AdminUsersRepository';
import { DrinkRepository } from '@/repository/DrinkRepository';
import { GamesRepository } from '@/repository/GamesRepository';
import { GrantsRepository } from '@/repository/GrantsRepository';
import { GroupsRepository } from '@/repository/GroupsRepository';
import { PlayerDataRepository } from '@/repository/PlayerDataRepository';
import type { GamesTable } from '@/types/supabaseTypes';

const dbError = { message: 'boom', code: '42501' };

beforeEach(() => {
  supabaseMock.reset();
});

describe('GamesRepository.upsertSetsToMatch', () => {
  const makeSet = (id: string): GamesTable<'sets'> =>
    ({
      id,
      created_at: '2026-10-01T00:00:00+00:00',
      match: 'match-1',
      set_number: 1,
      team_a_score: 21,
      team_b_score: 15,
      type: 'normal',
      set_awarded: null,
    }) as GamesTable<'sets'>;

  test('empty list: does not upsert and deletes all sets of the match', async () => {
    const result = await GamesRepository.upsertSetsToMatch('match-1', []);

    expect(result).toEqual([]);
    expect(supabaseMock.queries).toHaveLength(1);
    const [del] = supabaseMock.queries;
    expect(del.schema).toBe('games');
    expect(del.table).toBe('sets');
    expect(opNames(del)).toContain('delete');
    expect(opNames(del)).not.toContain('upsert');
    expect(op(del, 'eq')).toEqual(['match', 'match-1']);
    expect(op(del, 'not')).toBeUndefined();
    expect(opNames(del)).toContain('throwOnError');
  });

  test('non-empty list: upserts, then deletes all other sets of the match using the upserted ids', async () => {
    const sets = [makeSet('s1'), makeSet('s2')];
    supabaseMock.respond = (q) =>
      op(q, 'upsert') ? { data: [{ ...sets[0], id: 'db-1' }, { ...sets[1], id: 'db-2' }], error: null } : { data: null, error: null };

    const result = await GamesRepository.upsertSetsToMatch('match-1', sets);

    expect(supabaseMock.queries).toHaveLength(2);
    const [upsert, del] = supabaseMock.queries;
    expect(upsert.schema).toBe('games');
    expect(upsert.table).toBe('sets');
    expect(op(upsert, 'upsert')).toEqual([sets]);
    expect(opNames(upsert)).toEqual(expect.arrayContaining(['select', 'throwOnError']));

    expect(del.table).toBe('sets');
    expect(opNames(del)).toContain('delete');
    expect(op(del, 'eq')).toEqual(['match', 'match-1']);
    expect(op(del, 'not')).toEqual(['id', 'in', '(db-1,db-2)']);
    expect(opNames(del)).toContain('throwOnError');

    expect(result.map((x) => x.id)).toEqual(['db-1', 'db-2']);
  });

  test('propagates upsert errors and does not delete anything', async () => {
    supabaseMock.respond = (q) => (op(q, 'upsert') ? { data: null, error: dbError } : { data: null, error: null });

    await expect(GamesRepository.upsertSetsToMatch('match-1', [makeSet('s1')])).rejects.toEqual(dbError);
    expect(supabaseMock.queries.some((q) => opNames(q).includes('delete'))).toBe(false);
  });

  test('propagates delete errors', async () => {
    supabaseMock.respond = (q) => (op(q, 'delete') ? { data: null, error: dbError } : { data: [], error: null });

    await expect(GamesRepository.upsertSetsToMatch('match-1', [])).rejects.toEqual(dbError);
  });
});

describe('PlayerDataRepository', () => {
  const ownFilter = 'linked_user_id.eq.user-1,and(player.eq.user-1,linked_user_id.is.null)';

  test('updatePlayer matches legacy and linked players via .or and never via .eq("player")', async () => {
    supabaseMock.respond = () => ({ data: [{ player: 'user-1' }], error: null });

    const result = await PlayerDataRepository.updatePlayer('user-1', { rg_link: null });

    const [q] = supabaseMock.queries;
    expect(q.schema).toBe('games');
    expect(q.table).toBe('players');
    expect(op(q, 'update')).toEqual([{ rg_link: null }]);
    expect(op(q, 'or')).toEqual([ownFilter]);
    expect(opsNamed(q, 'eq')).toEqual([]);
    expect(result).toEqual([{ player: 'user-1' }]);
  });

  test('updateIndexHidden matches legacy and linked players via .or', async () => {
    supabaseMock.respond = () => ({ data: [], error: null });

    await PlayerDataRepository.updateIndexHidden('user-1', true);

    const [q] = supabaseMock.queries;
    expect(op(q, 'update')).toEqual([{ hide_rating: true }]);
    expect(op(q, 'or')).toEqual([ownFilter]);
    expect(opsNamed(q, 'eq')).toEqual([]);
  });

  test('updatePlayer rejects on error', async () => {
    supabaseMock.respond = () => ({ data: null, error: dbError });
    await expect(PlayerDataRepository.updatePlayer('user-1', {})).rejects.toEqual(dbError);
  });
});

describe('DrinkRepository', () => {
  test('deleteDrink deletes by uuid string', async () => {
    const id = '2f1d0b8e-6b55-4c8e-9f1f-3c9d6c1c1a11';
    await DrinkRepository.deleteDrink(id);
    const [q] = supabaseMock.queries;
    expect(q.table).toBe('drink');
    expect(opNames(q)).toContain('delete');
    expect(op(q, 'eq')).toEqual(['id', id]);
  });

  test('AdminDrinksRepository.deleteDrink deletes by uuid string and throws on error', async () => {
    const id = '2f1d0b8e-6b55-4c8e-9f1f-3c9d6c1c1a11';
    await AdminDrinksRepository.deleteDrink(id);
    expect(op(supabaseMock.queries[0], 'eq')).toEqual(['id', id]);

    supabaseMock.respond = () => ({ data: null, error: dbError });
    await expect(AdminDrinksRepository.deleteDrink(id)).rejects.toEqual(dbError);
  });
});

describe('GrantsRepository.fetchAdminGroups', () => {
  test('queries admin groups from event_groups_view', async () => {
    supabaseMock.respond = () => ({ data: [{ id: 'g1' }], error: null });

    await expect(GrantsRepository.fetchAdminGroups()).resolves.toEqual([{ id: 'g1' }]);
    const [q] = supabaseMock.queries;
    expect(q.table).toBe('event_groups_view');
    expect(op(q, 'eq')).toEqual(['role', 'admin']);
  });

  test('throws on error instead of returning an empty list', async () => {
    supabaseMock.respond = () => ({ data: null, error: dbError });
    await expect(GrantsRepository.fetchAdminGroups()).rejects.toEqual(dbError);
  });
});

describe('GamesRepository.deleteConstellationRound', () => {
  type Team = [string, string];
  const round: [Team, Team][] = [
    [['a1', 'a2'], ['b1', 'b2']],
    [['c1', 'c2'], ['d1', 'd2']],
  ];

  test('finds each match the user saved without an event and returns the ones that stay', async () => {
    supabaseMock.respond = (q) => {
      if (opNames(q).includes('delete')) return { data: [{ id: 'm-1' }], error: null }; // m-2 has scores, RLS keeps it
      const isFirst = opsNamed(q, 'eq').some(([col, val]) => col === 'a_player_1' && val === 'a1');
      return { data: [{ id: isFirst ? 'm-1' : 'm-2' }], error: null };
    };

    const kept = await GamesRepository.deleteConstellationRound('me', round);

    expect(kept).toEqual([round[1]]);
    const [lookup] = supabaseMock.queries;
    expect(opsNamed(lookup, 'eq')).toEqual(expect.arrayContaining([['created_by', 'me'], ['a_player_1', 'a1'], ['b_player_2', 'b2']]));
    expect(op(lookup, 'is')).toEqual(['event', null]);
    const del = supabaseMock.queries.find((q) => opNames(q).includes('delete'))!;
    expect(op(del, 'in')).toEqual(['id', ['m-1', 'm-2']]);
  });

  test('a match that no longer exists counts as deleted', async () => {
    supabaseMock.respond = () => ({ data: [], error: null });

    expect(await GamesRepository.deleteConstellationRound('me', round)).toEqual([]);
    expect(supabaseMock.queries.some((q) => opNames(q).includes('delete'))).toBe(false);
  });
});

describe('GamesRepository.fetchAvailablePlayers', () => {
  test('merges linked players with their user, keeps users without a player and guests, sorted by name', async () => {
    supabaseMock.respond = (q) => {
      if (q.table === 'user')
        return {
          data: [
            { id: 'u1', name: 'Bea', avatarUrl: null },
            { id: 'u2', name: 'Anna', avatarUrl: 'a.png' },
          ],
          error: null,
        };
      if (op(q, 'not')) return { data: [{ player: 'p1', linked_user_id: 'u1', rating: 5 }], error: null };
      return { data: [{ player: 'g1', linked_user_id: null, display_name: 'Carl' }], error: null };
    };

    const result = await GamesRepository.fetchAvailablePlayers();

    expect(result).toEqual([
      { id: 'u2', name: 'Anna', avatarUrl: 'a.png' },
      { player: 'p1', linked_user_id: 'u1', rating: 5, id: 'u1', name: 'Bea', avatarUrl: null },
      { player: 'g1', linked_user_id: null, display_name: 'Carl' },
    ]);
  });
});

describe('AdminDrinksRepository.addDrink', () => {
  test('inserts the drink without its id', async () => {
    await AdminDrinksRepository.addDrink({ id: 'd1', name: 'Mate', price: 2 } as never);

    expect(op(supabaseMock.queries[0], 'insert')).toEqual([{ name: 'Mate', price: 2 }]);
  });
});

// These used to swallow the error: the group page then said "not found" and a failed payment confirmation said "saved".
describe('errors are not swallowed', () => {
  test('GroupsRepository.fetchSingleGroupWithUsers rejects when the group view fails', async () => {
    supabaseMock.respond = (q) => (q.table === 'event_groups_view' ? { data: null, error: dbError } : { data: { mapping: [] }, error: null });
    await expect(GroupsRepository.fetchSingleGroupWithUsers('group-1')).rejects.toEqual(dbError);
  });

  test('GroupsRepository.fetchSingleGroupWithUsers returns null for a group the user cannot see', async () => {
    supabaseMock.respond = (q) => (q.table === 'event_groups_view' ? { data: null, error: null } : { data: null, error: null });
    await expect(GroupsRepository.fetchSingleGroupWithUsers('group-1')).resolves.toBeNull();
  });

  test('GroupsRepository.fetchRequestedUsers rejects on error', async () => {
    supabaseMock.respond = () => ({ data: null, error: dbError });
    await expect(GroupsRepository.fetchRequestedUsers('user-1')).rejects.toEqual(dbError);
  });

  test('AdminUsersRepository.confirmPayment rejects on error', async () => {
    supabaseMock.respond = () => ({ data: null, error: dbError });
    await expect(AdminUsersRepository.confirmPayment('user-1')).rejects.toEqual(dbError);
  });
});
