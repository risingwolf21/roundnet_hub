import { describe, expect, test, vi } from 'vitest';

vi.mock('@/lib/supabase', async () => (await import('./helpers/supabaseMock')).supabaseModule);

import { canBeOpponents } from '@/features/events/dialogs/constellations/drawSettings';
import { displayName } from '@/features/events/dialogs/constellations/roster';
import type { Team } from '@/features/events/dialogs/constellations/types';

describe('constellation board helpers', () => {
  test('displayName keeps names up to 16 characters and shortens longer ones', () => {
    expect(displayName('Maximilian Weber')).toBe('Maximilian Weber');
    expect(displayName('Maximilian Webers')).toBe('Maximilian W.');
    expect(displayName('Lena van der Berg')).toBe('Lena v.');
    expect(displayName('Bartholomäus-Friedrich')).toBe('Bartholomäus-Friedrich');
  });

  test('canBeOpponents allows one player of a fixed team, not teammates or two fixed teams', () => {
    const teams: Team[] = [
      ['a', 'b'],
      ['c', 'd'],
    ];
    expect(canBeOpponents('a', 'e', teams)).toBe(true);
    expect(canBeOpponents('e', 'f', teams)).toBe(true);
    expect(canBeOpponents('a', 'b', teams)).toBe(false);
    expect(canBeOpponents('a', 'c', teams)).toBe(false);
  });
});
