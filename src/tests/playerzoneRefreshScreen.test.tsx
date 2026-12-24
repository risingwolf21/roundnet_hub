import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, test, vi } from 'vitest';

const { mutateAsync, confirm, refetch, grants, updateGap } = vi.hoisted(() => ({
  mutateAsync: vi.fn(),
  confirm: vi.fn(),
  refetch: vi.fn(),
  grants: { perms: [] as string[] },
  updateGap: vi.fn(),
}));

vi.mock('@/lib/supabase', () => ({ supabase: {} }));
vi.mock('@sentry/react', () => ({ captureException: vi.fn() }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock('@/contexts/DialogsProvider', () => ({ useDialogs: () => ({ confirm }) }));
vi.mock('@/features/auth/GrantsContext', () => ({
  useGrants: () => ({
    user: { id: 'admin' },
    loading: false,
    hasPerm: (perm: string) => grants.perms.includes(perm),
    hasFeat: () => true,
  }),
}));
vi.mock('@/tanstack/games', () => ({
  useWomenGap: () => ({ data: 250, isLoading: false, isError: false, refetch: vi.fn() }),
  useUpdateWomenGap: () => ({ mutateAsync: updateGap, isPending: false }),
}));
vi.mock('@/components/ui/appbar', () => ({ AppBar: ({ title }: { title?: string }) => <header>{title}</header> }));
vi.mock('@/tanstack/player_data', () => ({
  usePlayerzoneStats: () => ({
    data: { linked: 25, withoutIndex: 3 },
    isLoading: false,
    isError: false,
    isSuccess: true,
    refetch,
  }),
  useRefreshPlayerzoneBatch: () => ({ mutateAsync, isPending: false }),
}));

import PlayerzoneRefreshScreen from '@/features/admin/PlayerzoneRefreshScreen';

beforeEach(() => {
  vi.clearAllMocks();
  grants.perms = [];
});

describe('PlayerzoneRefreshScreen', () => {
  test('runs every batch until `next` is null and sums up the result', async () => {
    confirm.mockResolvedValue(true);
    mutateAsync
      .mockResolvedValueOnce({
        total: 25,
        processed: 20,
        updated: 19,
        unrated: 1,
        failed: [{ rg_id: 'ANN1', name: 'Anna Becker', reason: 'not_found' }],
        next: 20,
      })
      .mockResolvedValueOnce({ total: 25, processed: 25, updated: 5, unrated: 0, failed: [], next: null });

    render(<PlayerzoneRefreshScreen />);
    await userEvent.click(screen.getByRole('button', { name: /admin.playerzone.start/ }));

    await waitFor(() => expect(screen.getByText('admin.playerzone.resultDone')).toBeInTheDocument());
    expect(mutateAsync.mock.calls).toEqual([[0], [20]]);
    expect(screen.getByText('24')).toBeInTheDocument(); // updated
    expect(screen.getByText('Anna Becker')).toBeInTheDocument();
    expect(screen.getByText(/admin\.playerzone\.reasons\.not_found/)).toBeInTheDocument();
    expect(refetch).toHaveBeenCalled();
  });

  test('does nothing when the confirmation is cancelled', async () => {
    confirm.mockResolvedValue(false);

    render(<PlayerzoneRefreshScreen />);
    await userEvent.click(screen.getByRole('button', { name: /admin.playerzone.start/ }));

    expect(mutateAsync).not.toHaveBeenCalled();
  });

  test('only games.admin sees the women gap; saving asks first because it replays every match', async () => {
    const { unmount } = render(<PlayerzoneRefreshScreen />);
    expect(screen.queryByText('admin.playerzone.womenGap')).not.toBeInTheDocument();
    unmount();

    grants.perms = ['games.admin'];
    confirm.mockResolvedValue(true);
    updateGap.mockResolvedValue(undefined);
    render(<PlayerzoneRefreshScreen />);
    const field = screen.getByLabelText('admin.playerzone.womenGapLabel');
    expect(field).toHaveValue(250);
    const save = screen.getByRole('button', { name: 'common.save' });
    expect(save).toBeDisabled();

    await userEvent.clear(field);
    await userEvent.type(field, '240');
    await userEvent.click(save);
    await waitFor(() => expect(updateGap).toHaveBeenCalledWith(240));
    expect(confirm).toHaveBeenCalledWith('admin.playerzone.womenGapConfirm');
  });
});
