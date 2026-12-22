import { describe, expect, test, vi } from 'vitest';

vi.mock('@/lib/supabase', () => ({ supabase: {} }));

import { summarizeRequiredItems } from '@/features/events/requiredItems';

const holder = (id: string, name: string) => ({ id, name }) as User;
const item = (id: number, name: string, h: User | null) =>
  ({ id, name, current_holder: h?.id ?? null, full_current_holder: h }) as unknown as FullItemHolder;

const anna = holder('u-anna', 'Anna');
const ben = holder('u-ben', 'Ben');
const items = [item(1, 'Grüner Schlüssel', anna), item(2, 'Gelber Schlüssel', ben), item(3, 'Netz', null)];
const attends = (u: User, state: EventAttendance = 'Attending') => ({ user: { id: u.id }, state });

describe('summarizeRequiredItems', () => {
  test('nothing needed or only unknown items: no row', () => {
    expect(summarizeRequiredItems([], items, [], 'me')).toBeNull();
    expect(summarizeRequiredItems([99], items, [], 'me')).toBeNull();
    // Events cached by an older app version have no required_items at all.
    expect(summarizeRequiredItems(undefined, items, [], 'me')).toBeNull();
  });

  test('status per item and the first holder who comes (also as trainer)', () => {
    const s = summarizeRequiredItems(
      [1, 2, 3],
      items,
      [attends(anna, 'Declined'), attends(ben, 'AttendingAsTrainer')],
      'me'
    )!;
    expect(s.items.map((x) => [x.item.name, x.status])).toEqual([
      ['Grüner Schlüssel', 'declined'],
      ['Gelber Schlüssel', 'coming'],
      ['Netz', 'unassigned'],
    ]);
    expect(s.coming?.name).toBe('Gelber Schlüssel');
    expect(s.mine).toBeUndefined();
    expect(s.waitingHolders).toEqual([]);
  });

  test('nobody with an item comes: holders without an answer are listed, the own item is marked', () => {
    const s = summarizeRequiredItems([1, 2], items, [], anna.id)!;
    expect(s.coming).toBeUndefined();
    expect(s.mine?.name).toBe('Grüner Schlüssel');
    expect(s.waitingHolders).toEqual(['Anna', 'Ben']);
  });
});
