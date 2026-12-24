import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { addDays, subDays } from 'date-fns';
import type { ReactNode } from 'react';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { formatDateToDatabase } from '@/utils';

const mocks = vi.hoisted(() => ({
  challenges: [] as unknown[],
  podiums: [] as unknown[],
  challenge: {} as Record<string, unknown>,
  ownEntries: [] as unknown[],
  leaderboard: [] as unknown[],
  addPoints: vi.fn(),
  openDialog: vi.fn(),
}));

vi.mock('@/lib/supabase', async () => (await import('./helpers/supabaseMock')).supabaseModule);
vi.mock('@sentry/react', () => ({ captureException: vi.fn(), withProfiler: (component: unknown) => component }));
vi.mock('@/lib/queryClient', () => ({ queryClient: { invalidateQueries: vi.fn() } }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn() } }));
vi.mock('@/contexts/DialogsProvider', () => ({ useDialogs: () => ({ open: mocks.openDialog }) }));
vi.mock('@/features/auth/GrantsContext', () => ({
  useGrants: () => ({ user: { id: 'me' }, hasPerm: () => true, hasFeat: () => true }),
}));
vi.mock('@/components/ui/appbar', () => ({
  AppBar: ({ title, actions }: { title: string; actions?: ReactNode }) => (
    <header>
      {title}
      {actions}
    </header>
  ),
}));
vi.mock('@/components/PullToRefresh', () => ({
  PullToRefresh: ({ children }: { children: ReactNode }) => <>{children}</>,
}));
vi.mock('@/tanstack/groups', () => ({
  groupKeys: {},
  useGroup: () => ({ data: { id: 'g1', name: 'Training', color: '#112233' } }),
  useGroups: () => ({ data: [{ id: 'g1', name: 'Training', user_group_role: 'admin' }] }),
}));
vi.mock('@/features/groups/dialogs/CreateOrUpdateGroupDialog', () => ({ CreateOrUpdateGroupDialog: () => null }));
vi.mock('@/tanstack/challenge', () => ({
  challengeKeys: { challengeInformation: () => [] },
  useChallenges: () => ({ data: mocks.challenges, isLoading: false, error: null }),
  useChallengePodiums: () => ({ data: mocks.podiums, isLoading: false, error: null }),
  useChallenge: () => ({ data: mocks.challenge, isLoading: false, isError: false }),
  useChallengeStatsForUser: () => ({ data: mocks.ownEntries }),
  useChallengeLeaderboard: () => ({ data: mocks.leaderboard, isLoading: false }),
  useInfiniteChallengeStats: () => ({ data: { pages: [] }, isLoading: false }),
  useInsertChallengeMutation: () => ({ mutateAsync: vi.fn() }),
  useUpdateChallengeMutation: () => ({ mutateAsync: vi.fn() }),
  useIncreasePointForUserMutation: () => ({ mutate: mocks.addPoints }),
}));

import ChallengeInformation from '@/features/challenges/ChallengeInformation';
import ChallengeList from '@/features/challenges/ChallengeList';
import { CreateOrUpdateChallengeDialog } from '@/features/challenges/dialogs/CreateOrUpdateChallengeDialog';
import { toast } from 'sonner';

const now = new Date();
const challenge = (changes: Record<string, unknown> = {}) => ({
  id: 'c1',
  name: 'Wand-Challenge',
  description: 'Jeden Tag an die Wand',
  group: 'g1',
  start_date: null,
  end_date: null,
  automated: false,
  max_points_per_day: 2,
  max_points_per_week: 5,
  category_enabled: true,
  comments_enabled: false,
  show_all_members: false,
  category_options: ['Wand'],
  created_at: '',
  ...changes,
});
const entry = (date: Date, count: number) => ({ id: date.getTime(), created_at: formatDateToDatabase(date), count });
const tile = (label: string) => screen.getByText(label).previousSibling;
const inRouter = (page: ReactNode) => render(<MemoryRouter>{page}</MemoryRouter>);

beforeEach(() => {
  vi.clearAllMocks();
  mocks.challenges = [];
  mocks.podiums = [];
  mocks.challenge = challenge();
  mocks.ownEntries = [];
  mocks.leaderboard = [];
});

describe('challenge list', () => {
  test('shows how long each challenge still runs', () => {
    mocks.challenges = [
      challenge({ id: '1', name: 'Bald', start_date: addDays(now, 2).toISOString() }),
      challenge({ id: '2', name: 'Offen' }),
      challenge({ id: '3', name: 'Heute', end_date: now.toISOString() }),
      challenge({ id: '4', name: 'Woche', end_date: addDays(now, 7).toISOString() }),
    ];
    inRouter(<ChallengeList />);
    const row = (name: string) => screen.getByText(name).closest('[data-slot="item"]') as HTMLElement;
    expect(row('Bald')).toHaveTextContent('Startet am');
    expect(row('Offen')).toHaveTextContent('Laufend');
    expect(row('Heute')).toHaveTextContent('Endet heute');
    expect(row('Woche')).toHaveTextContent('Endet in 7 Tagen');
  });

  test('tied winners of an ended challenge share the first place', () => {
    const player = (name: string, rank: number, score: number) => ({
      user_id: name,
      name,
      rank,
      score,
      image_url: null,
    });
    mocks.podiums = [
      {
        challenge_id: 'old',
        challenge_name: 'Sommer',
        end_date: '2026-08-01',
        podium: [player('Cleo', 2, 5), player('Anna', 1, 9), player('Ben', 1, 9)],
      },
    ];
    inRouter(<ChallengeList />);
    expect(screen.getByText('Anna, Ben')).toBeInTheDocument();
    expect(screen.getByText('🥈 Cleo')).toBeInTheDocument();
    expect(screen.getByText('9 Punkte')).toBeInTheDocument();
  });
});

describe('challenge page', () => {
  test('sums up my points and shows my rank', () => {
    mocks.ownEntries = [entry(now, 2), entry(subDays(now, 20), 3)];
    mocks.leaderboard = [
      { user: 'anna', total_points: 9 },
      { user: 'me', total_points: 5 },
    ];
    inRouter(<ChallengeInformation challengeId="c1" />);
    expect(tile('Deine Punkte')).toHaveTextContent('5');
    expect(tile('Dein Rang')).toHaveTextContent('#2');
    expect(tile('Heute')).toHaveTextContent('2 / 2');
  });

  test('an ended challenge opens on the leaderboard and takes no more points', () => {
    mocks.challenge = challenge({ end_date: formatDateToDatabase(subDays(now, 2)) });
    inRouter(<ChallengeInformation challengeId="c1" />);
    expect(screen.getByRole('radio', { name: 'Leaderboard' })).toBeChecked();
    expect(screen.getByText('Du hast bei dieser Challenge nicht mitgemacht.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Neuen Challengepunkt erstellen' })).not.toBeInTheDocument();
  });

  test('saves the points entered in the dialog', async () => {
    mocks.openDialog.mockResolvedValue({ date: now, image: null, count: 2, comment: 'hart', category: 'Wand' });
    inRouter(<ChallengeInformation challengeId="c1" />);
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Neuen Challengepunkt erstellen' })));
    await waitFor(() => expect(mocks.addPoints).toHaveBeenCalled());
    expect(mocks.addPoints.mock.calls[0][0]).toMatchObject({
      challenge: 'c1',
      created_at: now,
      count: 2,
      comment: 'hart',
    });
  });
});

describe('challenge form', () => {
  const onClose = vi.fn();
  const openForm = (existing?: ReturnType<typeof challenge>) =>
    render(
      <CreateOrUpdateChallengeDialog
        open
        payload={{ user: { id: 'me' } as never, challenge: existing as Challenge | undefined }}
        onClose={onClose}
      />
    );
  const limit = (title: string) => screen.getByText(title).parentElement!.parentElement as HTMLElement;

  test('a limit below 0 is removed', () => {
    openForm(challenge({ max_points_per_week: 1 }));
    const [minus] = within(limit('Maximale Punkte pro Woche')).getAllByRole('button');
    fireEvent.click(minus);
    fireEvent.click(within(limit('Maximale Punkte pro Woche')).getAllByRole('button')[0]);
    fireEvent.click(screen.getByRole('button', { name: 'Aktualisieren' }));
    expect(onClose).toHaveBeenCalledWith(expect.objectContaining({ max_points_per_week: null }));
  });

  test('says what is missing instead of saving', () => {
    openForm(challenge({ name: 'Kurz' }));
    fireEvent.click(screen.getByRole('button', { name: 'Aktualisieren' }));
    expect(toast.warning).toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
  });

  test('a category keeps the focus while it is renamed', () => {
    openForm(challenge());
    const category = screen.getByDisplayValue('Wand');
    category.focus();
    fireEvent.change(category, { target: { value: 'Wände' } });
    expect(screen.getByDisplayValue('Wände')).toHaveFocus();
  });
});
