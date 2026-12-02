import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, test, vi } from 'vitest';

const confirm = vi.hoisted(() => vi.fn());

vi.mock('@/lib/supabase', async () => (await import('./helpers/supabaseMock')).supabaseModule);
vi.mock('@sentry/react', () => ({ captureException: vi.fn() }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock('@/features/auth/GrantsContext', () => ({ useGrants: () => ({ user: null }) }));
vi.mock('@/components/ui/appbar', () => ({ AppBar: () => <header /> }));
vi.mock('@/contexts/DialogsProvider', () => ({ useDialogs: () => ({ selectMultipleUser: vi.fn(), confirm }) }));

import ConstellationsPage from '@/features/constellations/ConstellationsPage';

const STORAGE_KEY = 'constellations.session';

const addGuests = (names: string[]) => {
  for (const name of names) {
    fireEvent.change(screen.getByRole('textbox', { name: 'Name eines Gasts' }), { target: { value: name } });
    fireEvent.click(screen.getByRole('button', { name: 'Gast hinzufügen' }));
  }
};

beforeEach(() => {
  localStorage.clear();
  confirm.mockReset().mockResolvedValue(true);
});

describe('ConstellationsPage', () => {
  test('draws a match from typed-in guests and keeps the saved round on the device', async () => {
    const { unmount } = render(<ConstellationsPage />);
    expect(screen.getByText('Zu wenige Spieler')).toBeInTheDocument();

    addGuests(['Anna', 'Ben', 'Cleo', 'Dave', 'Emil']);
    expect(screen.getByText('Spieler · 5/5')).toBeInTheDocument();
    expect(screen.getByText('Netz 1')).toBeInTheDocument();
    expect(screen.getByText('Pausieren')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Runde 1 speichern' }));
    expect(await screen.findByRole('radio', { name: 'Runde 1 ✓' })).toBeInTheDocument();
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}');
    expect(stored.roster).toHaveLength(5);
    expect(stored.rounds).toHaveLength(1);

    unmount();
    render(<ConstellationsPage />);
    expect(screen.getByRole('radio', { name: 'Runde 1 ✓' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Runde 2 speichern' })).toBeInTheDocument();
    // Who sat out in round 1 plays in round 2.
    const benched = stored.roster.find((p: { id: string }) => !stored.rounds[0].flat(2).includes(p.id));
    expect(within(screen.getByRole('list', { name: 'Spiele' })).getByText(benched.name)).toBeInTheDocument();
  });

  test('a guest who is switched off can be removed', () => {
    render(<ConstellationsPage />);
    addGuests(['Anna', 'Ben']);

    expect(screen.queryByRole('button', { name: 'Anna entfernen' })).toBeNull();
    fireEvent.click(screen.getByRole('switch', { name: 'Anna spielt mit' }));
    fireEvent.click(screen.getByRole('button', { name: 'Anna entfernen' }));

    expect(screen.getByText('Spieler · 1/1')).toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}').roster.map((p: { name: string }) => p.name)).toEqual(['Ben']);
  });

  test('starting over removes all players and rounds after confirming', async () => {
    render(<ConstellationsPage />);
    addGuests(['Anna', 'Ben', 'Cleo', 'Dave']);

    fireEvent.click(screen.getByRole('button', { name: 'Neu starten' }));

    await waitFor(() => expect(screen.getByText('Spieler · 0/0')).toBeInTheDocument());
    expect(confirm).toHaveBeenCalled();
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}')).toEqual({ roster: [], rounds: [], names: {} });
  });
});
