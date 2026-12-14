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
  });

  test('the user holds a needed item', () => {
    expect(summarizeRequiredItems([1, 2], items, [], anna.id)).toEqual({ names: ['Grüner Schlüssel', 'Gelber Schlüssel'], state: 'yours', item: 'Grüner Schlüssel' });
  });

  test('a holder attends (also as trainer)', () => {
    expect(summarizeRequiredItems([1, 2], items, [attends(ben, 'AttendingAsTrainer')], 'me')).toEqual({
      names: ['Grüner Schlüssel', 'Gelber Schlüssel'], state: 'coming', item: 'Gelber Schlüssel', holder: 'Ben',
    });
  });

  test('holders declined or have not answered: missing', () => {
    expect(summarizeRequiredItems([1, 3], items, [attends(anna, 'Declined')], 'me')).toEqual({ names: ['Grüner Schlüssel', 'Netz'], state: 'missing' });
  });
});
