import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { toast } from 'sonner';
import { beforeEach, expect, test, vi } from 'vitest';

const { createMatch } = vi.hoisted(() => ({ createMatch: vi.fn() }));

vi.mock('@/lib/supabase', async () => (await import('./helpers/supabaseMock')).supabaseModule);
vi.mock('@sentry/react', () => ({ captureException: vi.fn(), withProfiler: (component: unknown) => component }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock('@/features/auth/GrantsContext', () => ({
  useGrants: () => ({ user: { id: 'me' }, loading: false, hasPerm: () => true, hasFeat: () => true }),
}));
vi.mock('@/tanstack/games', async (importOriginal) => {
  const me = { id: 'me', name: 'Kim Wolf', player: 'p-me', linked_user_id: 'me' };
  const players = [
    me,
    { id: 'u2', name: 'Alex Meier', player: 'p2', linked_user_id: 'u2' },
    // A user without a player record yet.
    { id: 'u3', name: 'Sam von Huber' },
    { player: 'guest1', display_name: 'Gast Klein', linked_user_id: null, start_level: 'basic' },
  ];
  return {
    ...(await importOriginal<typeof import('@/tanstack/games')>()),
    usePlayers: () => ({ data: { players, me }, isLoading: false }),
    useCreateMatch: () => ({ mutate: createMatch }),
  };
});

import DialogsProvider, { useDialogs } from '@/contexts/DialogsProvider';
import ReportScore from '@/features/games/ReportScore';

const user = userEvent.setup();

let result: Promise<unknown>;
const OpenForm = () => {
  const dialogs = useDialogs();
  return <button onClick={() => (result = dialogs.open(ReportScore, { eventId: 'event1' }))}>Öffnen</button>;
};

const openForm = async () => {
  render(
    <DialogsProvider>
      <OpenForm />
    </DialogsProvider>
  );
  await user.click(screen.getByRole('button', { name: 'Öffnen' }));
  await screen.findByRole('dialog', { name: 'Spiel erstellen' });
};

const form = () => within(screen.getByRole('dialog', { name: 'Spiel erstellen', hidden: true }));
const save = () => user.click(form().getByRole('button', { name: 'Speichern' }));
const scores = () => form().getAllByRole('spinbutton');

/** The slots in reading order: 0 = team A player 1, 1 = team B player 1, 2 = team A player 2, 3 = team B player 2. */
const pick = async (slot: number, name: string) => {
  const slots = [...document.querySelectorAll<HTMLElement>('[role="dialog"] [data-slot="item"]')];
  await user.click(slots[slot]);
  const search = await screen.findByRole('searchbox');
  await user.type(search, name.slice(0, 5));
  await user.click(within(search.closest<HTMLElement>('[role="dialog"]')!).getByText(name));
  await waitFor(() => expect(screen.queryByRole('searchbox')).not.toBeInTheDocument());
};
const pickEveryone = async () => {
  await pick(2, 'Alex Meier');
  await pick(1, 'Sam von Huber');
  await pick(3, 'Gast Klein');
};

beforeEach(() => {
  vi.clearAllMocks();
});

test('names the first player that is missing', async () => {
  await openForm();
  await save();
  expect(toast.error).toHaveBeenLastCalledWith('Spieler 2 von Team A ist nicht festgelegt');

  await pick(2, 'Alex Meier');
  await save();
  expect(toast.error).toHaveBeenLastCalledWith('Spieler 1 von Team B ist nicht festgelegt');

  await pick(1, 'Sam von Huber');
  await save();
  expect(toast.error).toHaveBeenLastCalledWith('Spieler 2 von Team B ist nicht festgelegt');
  expect(createMatch).not.toHaveBeenCalled();
});

test('asks for scores in every set', async () => {
  await openForm();
  await pickEveryone();
  await save();
  expect(toast.error).toHaveBeenLastCalledWith('Satz 1: Es müssen Punkte eingetragen werden');

  await user.type(scores()[0], '9');
  await user.type(scores()[1], '9');
  await save();
  expect(toast.error).toHaveBeenLastCalledWith('Satz 1: Unentschieden ist nicht möglich');
  expect(createMatch).not.toHaveBeenCalled();
});

test('saves the match with its players, sets and spezi points', async () => {
  await openForm();
  await pickEveryone();
  await user.type(scores()[0], '21');
  await user.type(scores()[1], '15');
  // The "+" button has no name yet; it follows the first set.
  await user.click(form().getAllByRole('button', { name: '' }).at(-1)!);
  await user.type(scores()[2], '18');
  await user.type(scores()[3], '21');
  await user.click(form().getByRole('checkbox', { name: 'Spezi-Punkte erfassen' }));
  await user.type(scores()[5], '3');
  await user.click(form().getByRole('checkbox', { name: 'Spezi-Satz zugesprochen' }));
  await user.click(form().getByRole('switch', { name: 'Wertung' }));
  await save();

  expect(toast.error).not.toHaveBeenCalled();
  const [match, { onSuccess }] = createMatch.mock.calls[0];
  expect(match).toEqual({
    sets: [
      expect.objectContaining({ set_number: 1, team_a_score: 21, team_b_score: 15 }),
      expect.objectContaining({ set_number: 2, team_a_score: 18, team_b_score: 21 }),
    ],
    team_a: { name: 'Wolf/Meier', player_1: 'p-me', player_1_level: null, player_2: 'p2', player_2_level: null },
    // Without a player record the user id is sent; a guest brings their start level.
    team_b: { name: 'Huber/Klein', player_1: 'u3', player_1_level: null, player_2: 'guest1', player_2_level: 'basic' },
    rating_enabled: false,
    is_public: true,
    created_by: 'me',
    playerNamesMapping: { 'p-me': 'Kim Wolf', p2: 'Alex Meier', u3: 'Sam von Huber', guest1: 'Gast Klein' },
    event: 'event1',
    spezi_set: { team_a_score: 0, team_b_score: 3, set_awarded: true },
  });

  act(() => onSuccess());
  // The form closes.
  await expect(result).resolves.toBeUndefined();
}, 20000);

test('a new guest can be created while picking a player', async () => {
  await openForm();
  await user.click(document.querySelectorAll<HTMLElement>('[role="dialog"] [data-slot="item"]')[2]);
  await user.click(await screen.findByRole('button', { name: 'Erstellen' }));
  await user.type(await screen.findByLabelText('Spielername'), 'Neue Person');
  await user.click(
    within(screen.getByRole('dialog', { name: 'Gastspieler erstellen' })).getByRole('button', { name: 'Speichern' })
  );

  expect(await form().findByText('Neue Person')).toBeInTheDocument();
});
