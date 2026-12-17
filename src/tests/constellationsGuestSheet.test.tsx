import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, test, vi } from 'vitest';

vi.mock('@/lib/supabase', async () => (await import('./helpers/supabaseMock')).supabaseModule);

import { GuestSheet } from '@/features/events/dialogs/GuestSheet';
import type { RosterPlayer } from '@/features/events/dialogs/ConstellationsBoard';

const LEVELS = {
  basic: { open: 1000, women: 750 },
  intermediate: { open: 1100, women: 850 },
  advanced: { open: 1250, women: 1000 },
  contender: { open: 1400, women: 1150 },
};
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

describe('GuestSheet', () => {
  test('creates a new guest with the picked level as start index and the picked gender', () => {
    const onClose = renderSheet();
    const add = screen.getByRole('button', { name: 'Gast hinzufügen' });
    expect(add).toBeDisabled();

    fireEvent.change(screen.getByLabelText('Name eines Gasts'), { target: { value: '  Lena  ' } });
    expect(screen.getByText('Startet mit Index 1100.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('radio', { name: 'Advanced' }));
    fireEvent.click(screen.getByRole('radio', { name: 'Weiblich' }));
    // Women start one women gap lower than the division value.
    expect(screen.getByText('Startet mit Index 1000.')).toBeInTheDocument();
    fireEvent.click(add);

    const guest = onClose.mock.calls[0][0];
    expect(guest).toMatchObject({
      name: 'Lena',
      rating: 1000,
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
