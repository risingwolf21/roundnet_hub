import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, test, vi } from 'vitest';

vi.mock('@/lib/supabase', async () => (await import('./helpers/supabaseMock')).supabaseModule);
vi.mock('@/tanstack/games', () => ({ useWomenGap: () => ({ data: 250 }) }));

import { GuestSheet } from '@/features/events/dialogs/GuestSheet';
import type { RosterPlayer } from '@/features/events/dialogs/constellations/roster';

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
  render(<GuestSheet open onClose={onClose} payload={{ guests }} />);
  return onClose;
};

describe('GuestSheet', () => {
  test('creates a new guest with the typed start index and the picked gender', () => {
    const onClose = renderSheet();
    const add = screen.getByRole('button', { name: 'Gast hinzufügen' });
    expect(add).toBeDisabled();

    fireEvent.change(screen.getByLabelText('Name eines Gasts'), { target: { value: '  Lena  ' } });
    const index = screen.getByLabelText('Index');
    expect(index).toHaveValue(1200);
    // Until a number is typed, women start lower by the women gap at 1200 (190).
    fireEvent.click(screen.getByRole('radio', { name: 'Weiblich' }));
    expect(index).toHaveValue(1010);
    fireEvent.change(index, { target: { value: '1180' } });
    fireEvent.click(add);

    const guest = onClose.mock.calls[0][0];
    expect(guest).toMatchObject({ name: 'Lena', rating: 1180, gender: 'w', missing: true, guest: true, active: true });
    expect(guest.id).toMatch(/^[0-9a-f-]{36}$/);
  });

  test('an index outside 0 to 3000 blocks adding the guest', () => {
    renderSheet();
    fireEvent.change(screen.getByLabelText('Name eines Gasts'), { target: { value: 'Lena' } });
    fireEvent.change(screen.getByLabelText('Index'), { target: { value: '5000' } });
    expect(screen.getByText('Gib eine ganze Zahl von 0 bis 3000 ein.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Gast hinzufügen' })).toBeDisabled();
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
