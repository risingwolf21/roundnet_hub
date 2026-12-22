import { beforeEach, describe, expect, test, vi } from 'vitest';

// A chainable stand-in for supabase.from(...): records the write and the filters.
const { calls, from, rpc } = vi.hoisted(() => {
  const calls: { table: string; op: string; args: unknown[]; filters: [string, unknown][] }[] = [];
  const from = vi.fn((table: string) => {
    const builder = (op: string, args: unknown[]) => {
      const call = { table, op, args, filters: [] as [string, unknown][] };
      calls.push(call);
      const chain = {
        eq: (col: string, value: unknown) => (call.filters.push([col, value]), chain),
        throwOnError: () => Promise.resolve({ data: null }),
      };
      return chain;
    };
    return {
      insert: (...args: unknown[]) => builder('insert', args),
      update: (...args: unknown[]) => builder('update', args),
      delete: (...args: unknown[]) => builder('delete', args),
    };
  });
  const rpc = vi.fn(() => ({ throwOnError: () => Promise.resolve({ data: 'ann-1' }) }));
  return { calls, from, rpc };
});
vi.mock('@/lib/supabase', () => ({ supabase: { from, rpc } }));

import { AnnouncementRepository } from '@/repository/AnnouncementRepository';

describe('AnnouncementRepository.react', () => {
  beforeEach(() => (calls.length = 0));

  test('a first reaction is inserted', async () => {
    await AnnouncementRepository.react('ann-1', 'me', '👍', null);
    expect(calls).toEqual([
      {
        table: 'announcement_reactions',
        op: 'insert',
        args: [{ announcement: 'ann-1', user: 'me', emoji: '👍' }],
        filters: [],
      },
    ]);
  });

  test('picking another emoji replaces your reaction', async () => {
    await AnnouncementRepository.react('ann-1', 'me', '🎉', '👍');
    expect(calls).toEqual([
      {
        table: 'announcement_reactions',
        op: 'update',
        args: [{ emoji: '🎉' }],
        filters: [
          ['announcement', 'ann-1'],
          ['user', 'me'],
        ],
      },
    ]);
  });

  test('tapping your own emoji again removes it', async () => {
    await AnnouncementRepository.react('ann-1', 'me', '👍', '👍');
    expect(calls).toEqual([
      {
        table: 'announcement_reactions',
        op: 'delete',
        args: [],
        filters: [
          ['announcement', 'ann-1'],
          ['user', 'me'],
        ],
      },
    ]);
  });
});

describe('AnnouncementRepository.create', () => {
  beforeEach(() => (calls.length = 0));
  const draft = { title: 'T', body: '', groups: ['g'], event: null, pinned_until: null };

  test('comments stay on without a second request', async () => {
    await AnnouncementRepository.create({ ...draft, comments_enabled: true });
    expect(calls).toEqual([]);
  });

  test('comments off is a follow-up update of the new announcement', async () => {
    expect(await AnnouncementRepository.create({ ...draft, comments_enabled: false })).toBe('ann-1');
    expect(calls).toEqual([
      { table: 'announcements', op: 'update', args: [{ comments_enabled: false }], filters: [['id', 'ann-1']] },
    ]);
  });
});
