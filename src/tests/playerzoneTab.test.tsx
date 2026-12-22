import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, test, vi } from 'vitest';

const { updatePlayer, ranking } = vi.hoisted(() => ({ updatePlayer: { mutate: vi.fn() }, ranking: { visible: true } }));

vi.mock('@/lib/supabase', () => ({ supabase: {} }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn() } }));
vi.mock('@/tanstack/player_data', () => ({
  usePlayer: () => ({ data: null }),
  useUpdateIndexHidden: () => ({ mutate: vi.fn(), isPending: false }),
  useUpdatePlayer: () => updatePlayer,
}));
vi.mock('@/features/games/rankingAccess', () => ({ useCanSeeRanking: () => ranking.visible }));
vi.mock('@/tanstack/user', () => ({
  useUpdateAvatarFromPlayerMutation: () => ({ mutate: vi.fn(), isPending: false }),
}));

import { PlayerzoneTab } from '@/features/profile/tabs/PlayerzoneTab';
import type { UserWithGroups } from '@/types/supabaseTypes';

const user = { id: 'user-1', name: 'Test User', groups: [] } as unknown as UserWithGroups;

const playerData = {
  player: 'user-1',
  rg_avatar_url: 'https://example.com/avatar.png',
  rg_index: 1234,
  rg_id: 'TES1',
  gender: 'm',
  hide_rating: false,
  ranking_category: 'open',
  start_level: null,
} as unknown as Parameters<typeof PlayerzoneTab>[0]['player_data'];

beforeEach(() => {
  vi.clearAllMocks();
  ranking.visible = true;
});

describe('PlayerzoneTab', () => {
  const save = () => fireEvent.click(screen.getByRole('button', { name: 'profile.playerzone.saveChanges' }));
  const typeRgId = (value: string) =>
    fireEvent.change(screen.getByLabelText('profile.playerzone.rgIdLabel'), { target: { value } });

  test('only sends rg_id and gender; rg_index / rg_avatar_url are left to the server', () => {
    render(<PlayerzoneTab user={user} player_data={playerData} />);

    typeRgId(' sar221 ');
    save();

    expect(updatePlayer.mutate).toHaveBeenCalledTimes(1);
    const [vars] = updatePlayer.mutate.mock.calls[0];
    expect(vars).toEqual({ updates: { rg_id: 'SAR221', gender: 'm' } });
    expect(vars.updates).not.toHaveProperty('rg_link');
    expect(vars.updates).not.toHaveProperty('rg_avatar_url');
    expect(vars.updates).not.toHaveProperty('rg_index');
  });

  test.each(['221', 'SA221', 'https://playerzone.roundnetgermany.de/players/221-sarah-kiel'])(
    'does not save %s, which is not an RG ID',
    (value) => {
      render(<PlayerzoneTab user={user} player_data={playerData} />);

      typeRgId(value);
      save();

      expect(updatePlayer.mutate).not.toHaveBeenCalled();
    }
  );

  test('an empty field unlinks the playerzone profile', () => {
    render(<PlayerzoneTab user={user} player_data={playerData} />);

    typeRgId('');
    save();

    const [vars] = updatePlayer.mutate.mock.calls[0];
    expect(vars.updates.rg_id).toBeNull();
  });

  test.each([
    ['not_found', 'profile.playerzone.rgIdNotFound'],
    ['invalid_rg_id', 'profile.playerzone.rgIdNotFound'],
    ['fetch_failed', 'profile.playerzone.rgDataUnreadable'],
    ['unreadable', 'profile.playerzone.rgDataUnreadable'],
  ])('a failed lookup (%s) is shown at the RG ID field and Save stays enabled to retry', (code, text) => {
    render(<PlayerzoneTab user={user} player_data={{ ...playerData!, rg_fetch_error: code }} />);

    expect(screen.getByText(text)).toBeInTheDocument();
    expect(screen.getByLabelText('profile.playerzone.rgIdLabel')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByRole('button', { name: 'profile.playerzone.saveChanges' })).toBeEnabled();
  });

  test('the lookup error hides while a different RG ID is typed', () => {
    render(<PlayerzoneTab user={user} player_data={{ ...playerData!, rg_fetch_error: 'not_found' }} />);

    typeRgId('SAR221');

    expect(screen.queryByText('profile.playerzone.rgIdNotFound')).not.toBeInTheDocument();
    expect(screen.getByLabelText('profile.playerzone.rgIdLabel')).toHaveAttribute('aria-invalid', 'false');
  });

  test('the start level is only offered without an RG index', () => {
    const { unmount } = render(<PlayerzoneTab user={user} player_data={playerData} />);
    expect(screen.getByText('profile.playerzone.rankingCategory')).toBeInTheDocument();
    expect(screen.queryByText('profile.playerzone.startLevel')).not.toBeInTheDocument();
    unmount();

    render(<PlayerzoneTab user={user} player_data={{ ...playerData!, rg_index: null }} />);
    expect(screen.getByText('profile.playerzone.startLevel')).toBeInTheDocument();
  });

  test('the start level is not offered while the last RG index still counts after a reset', () => {
    render(<PlayerzoneTab user={user} player_data={{ ...playerData!, rg_index: null, last_rg_index: 1162 }} />);
    expect(screen.queryByText('profile.playerzone.startLevel')).not.toBeInTheDocument();
  });

  test('the ranking category is only offered to people who see the ranking', () => {
    ranking.visible = false;
    render(<PlayerzoneTab user={user} player_data={playerData} />);
    expect(screen.queryByText('profile.playerzone.rankingCategory')).not.toBeInTheDocument();
  });
});
