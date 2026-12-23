import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, test, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  season: {} as Record<string, unknown>,
  setSeason: vi.fn(),
  discover: vi.fn(),
  refreshLeague: vi.fn(),
  refreshGames: vi.fn(),
  invalidate: vi.fn(),
  confirm: vi.fn(),
}));

vi.mock('@sentry/react', () => ({ captureException: vi.fn() }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock('@/contexts/DialogsProvider', () => ({ useDialogs: () => ({ confirm: mocks.confirm }) }));
vi.mock('@/features/auth/GrantsContext', () => ({ useGrants: () => ({ user: { id: 'admin' } }) }));
vi.mock('@/components/ui/appbar', () => ({ AppBar: ({ title }: { title: string }) => <header>{title}</header> }));
vi.mock('@/features/bundesliga/useBundesliga', () => ({
  useBundesligaSeason: () => mocks.season,
  useSetBundesligaSeason: () => ({ mutate: mocks.setSeason, isPending: false }),
  useDiscoverBundesligaLeagues: () => ({ mutateAsync: mocks.discover }),
  useRefreshBundesligaLeague: () => ({ mutateAsync: mocks.refreshLeague }),
  useRefreshBundesligaGames: () => ({ mutateAsync: mocks.refreshGames }),
  invalidateBundesliga: mocks.invalidate,
}));

import BundesligaAdminScreen from '@/features/admin/BundesligaAdminScreen';
import { toast } from 'sonner';

const result = { teams: 8, players: 40, played: 12, encounters: 28 };
const startRun = () => fireEvent.click(screen.getByRole('button', { name: 'Jetzt neu laden' }));

beforeEach(() => {
  vi.resetAllMocks();
  mocks.season = {
    isLoading: false,
    isError: false,
    data: { name: 'Bundesliga 2026', tournament_slug: '12-bundesliga-2026', leagues: [] },
  };
  mocks.confirm.mockResolvedValue(true);
  mocks.discover.mockResolvedValue({
    leagues: [
      { id: 1, name: '1. Liga' },
      { id: 2, name: '2. Liga' },
    ],
  });
  mocks.refreshLeague.mockResolvedValue(result);
  mocks.refreshGames.mockResolvedValue({ fetched: 0, pending: 0 });
});

describe('BundesligaAdminScreen', () => {
  test('only saves a season with a tournament link', () => {
    render(<BundesligaAdminScreen />);
    const save = screen.getByRole('button', { name: 'Saison übernehmen' });
    const link = screen.getByRole('textbox');
    fireEvent.click(save);
    expect(link).toHaveAttribute('aria-invalid', 'true');
    expect(mocks.setSeason).not.toHaveBeenCalled();

    fireEvent.change(link, { target: { value: ' https://playerzone.example/tournaments/15-bundesliga-2027 ' } });
    expect(link).toHaveAttribute('aria-invalid', 'false');
    fireEvent.click(save);
    expect(mocks.setSeason.mock.calls[0][0]).toBe('https://playerzone.example/tournaments/15-bundesliga-2027');
  });

  test('loads the games of a league until none are pending, then the next league', async () => {
    mocks.refreshGames
      .mockResolvedValueOnce({ fetched: 10, pending: 5 })
      .mockResolvedValueOnce({ fetched: 5, pending: 0 })
      .mockResolvedValueOnce({ fetched: 3, pending: 0 });
    render(<BundesligaAdminScreen />);
    startRun();
    await waitFor(() => expect(toast.success).toHaveBeenCalled());
    expect(mocks.refreshGames.mock.calls).toEqual([[1], [1], [2]]);
    expect(screen.getByText(/15 Begegnungen mit Einzelspielen/)).toBeInTheDocument();
    expect(mocks.invalidate).toHaveBeenCalled();
  });

  test('does not repeat a call that loaded no games', async () => {
    mocks.refreshGames.mockResolvedValue({ fetched: 0, pending: 4 });
    render(<BundesligaAdminScreen />);
    startRun();
    await waitFor(() => expect(toast.success).toHaveBeenCalled());
    expect(mocks.refreshGames.mock.calls).toEqual([[1], [2]]);
  });

  test('a league that fails is listed and does not stop the others', async () => {
    mocks.refreshLeague.mockRejectedValueOnce(new Error('playerzone is down'));
    render(<BundesligaAdminScreen />);
    startRun();
    await waitFor(() => expect(toast.error).toHaveBeenCalled());
    expect(screen.getByText('playerzone is down')).toBeInTheDocument();
    expect(mocks.refreshLeague.mock.calls).toEqual([[1], [2]]);
  });

  test('stops after the league that is loading', async () => {
    let finishLeague = (_: typeof result) => {};
    mocks.refreshLeague.mockReturnValueOnce(new Promise((resolve) => (finishLeague = resolve)));
    render(<BundesligaAdminScreen />);
    startRun();
    fireEvent.click(await screen.findByRole('button', { name: 'Anhalten' }));
    await waitFor(() => expect(mocks.refreshLeague).toHaveBeenCalled());
    finishLeague(result);
    await waitFor(() => expect(screen.queryByRole('progressbar')).not.toBeInTheDocument());
    expect(mocks.refreshLeague).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('alert')).toHaveTextContent('1 von 2');
  });
});
