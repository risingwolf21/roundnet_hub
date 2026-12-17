import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, test, vi } from 'vitest';

vi.mock('@/lib/supabase', async () => (await import('./helpers/supabaseMock')).supabaseModule);

import { GuestSheet } from '@/features/events/dialogs/GuestSheet';
import { startLevelIndexes } from '@/features/events/dialogs/startLevels';
import type { RosterPlayer } from '@/features/events/dialogs/ConstellationsBoard';

const LEVELS = { beginner: 1040, intermediate: 1205, advanced: 1315 };
const TOM: RosterPlayer = {
  id: 'g-tom',
  name: 'Tom Gast',
  rating: 1260,
  gender: 'm',
  missing: false,
  guest: true,
  active: true,
  mustPlay: false,
};

const renderSheet = (guests: RosterPlayer[] = []) => {
  const onClose = vi.fn();
  render(<GuestSheet open onClose={onClose} payload={{ guests, levels: LEVELS }} />);
  return onClose;
};

describe('startLevelIndexes', () => {
  test('uses the 25th / 50th / 75th percentile of the RG indexes', () => {
    expect(startLevelIndexes([1400, 1000, 1200, 1100, 1300])).toEqual({
      beginner: 1100,
      intermediate: 1200,
      advanced: 1300,
    });
  });

  test('falls back to 1000 without any RG index', () => {
    expect(startLevelIndexes([])).toEqual({ beginner: 1000, intermediate: 1000, advanced: 1000 });
  });
});

describe('GuestSheet', () => {
  test('creates a new guest with the picked level as start index and the picked gender', () => {
    const onClose = renderSheet();
    const add = screen.getByRole('button', { name: 'Gast hinzufügen' });
    expect(add).toBeDisabled();

    fireEvent.change(screen.getByLabelText('Name eines Gasts'), { target: { value: '  Lena  ' } });
    expect(screen.getByText('Startet mit Index 1205.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('radio', { name: 'Fortgeschritten' }));
    fireEvent.click(screen.getByRole('radio', { name: 'Weiblich' }));
    fireEvent.click(add);

    const guest = onClose.mock.calls[0][0];
    expect(guest).toMatchObject({
      name: 'Lena',
      rating: 1315,
      level: 'advanced',
      gender: 'w',
      missing: true,
      guest: true,
      active: true,
    });
    expect(guest.id).toMatch(/^[0-9a-f-]{36}$/);
  });

  test('suggests a guest who already played instead of creating the same person again', () => {
    const onClose = renderSheet([TOM]);
    fireEvent.change(screen.getByLabelText('Name eines Gasts'), { target: { value: 'tom' } });

    expect(screen.getByText('Gast · Index 1260')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Trotzdem neu hinzufügen' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Tom Gast übernehmen' }));
    expect(onClose).toHaveBeenCalledWith(TOM);
  });
});
