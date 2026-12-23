import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, test, vi } from 'vitest';

const { mutation } = vi.hoisted(() => ({
  mutation: { mutate: vi.fn(), matchId: null as string | null },
}));

vi.mock('@/lib/supabase', () => ({ supabase: {} }));
vi.mock('@sentry/react', () => ({ captureException: vi.fn() }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock('@/tanstack/games', () => ({
  useUpsertSetsToMatch: (matchId: string) => {
    mutation.matchId = matchId;
    return { mutate: mutation.mutate, isPending: false };
  },
}));

import { ReportSetsDialog } from '@/features/games/dialogs/ReportSetsDialog';

const existingSet = {
  id: 'set-1',
  created_at: '2026-10-01T10:00:00+00:00',
  set_number: 1,
  match: 'match-1',
  team_a_score: 21,
  team_b_score: 18,
  type: 'normal',
  set_awarded: null,
} as MatchSet;

const payload = { matchId: 'match-1', team_a_name: 'Team A', team_b_name: 'Team B', sets: [existingSet] };

beforeEach(() => {
  vi.clearAllMocks();
});

describe('ReportSetsDialog', () => {
  test('closes with the saved sets returned by the mutation', async () => {
    const savedSets = [{ ...existingSet, id: 'db-set-1' }];
    mutation.mutate.mockImplementation((_vars, opts: { onSuccess: (result: unknown) => void }) =>
      opts.onSuccess(savedSets)
    );
    const onClose = vi.fn();

    render(<ReportSetsDialog payload={payload} open onClose={onClose} />);

    fireEvent.click(await screen.findByRole('button', { name: 'Speichern' }));

    expect(mutation.matchId).toBe('match-1');
    expect(mutation.mutate).toHaveBeenCalledWith(
      { sets: [expect.objectContaining({ id: 'set-1', team_a_score: 21, team_b_score: 18 })] },
      expect.any(Object)
    );
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledWith(savedSets);
  });

  test('does not close when saving fails', async () => {
    mutation.mutate.mockImplementation((_vars, opts: { onError: (error: Error) => void }) =>
      opts.onError(new Error('nope'))
    );
    const onClose = vi.fn();

    render(<ReportSetsDialog payload={payload} open onClose={onClose} />);

    fireEvent.click(await screen.findByRole('button', { name: 'Speichern' }));

    expect(onClose).not.toHaveBeenCalled();
  });

  const save = async () => {
    fireEvent.click(await screen.findByRole('button', { name: 'Speichern' }));
    return mutation.mutate.mock.calls[0][0].sets as MatchSet[];
  };
  const type = (index: number, value: string) =>
    fireEvent.change(screen.getAllByRole('spinbutton')[index], { target: { value } });

  test('starts with one empty set for a match without scores', async () => {
    render(<ReportSetsDialog payload={{ ...payload, sets: [] }} open onClose={vi.fn()} />);
    type(1, '21');
    expect(await save()).toMatchObject([
      { set_number: 1, match: 'match-1', team_a_score: 0, team_b_score: 21, type: 'normal' },
    ]);
  });

  test('sets can be added and removed, and are numbered again', async () => {
    const secondSet = { ...existingSet, id: 'set-2', set_number: 2, team_a_score: 11 };
    render(<ReportSetsDialog payload={{ ...payload, sets: [existingSet, secondSet] }} open onClose={vi.fn()} />);

    const [removeFirst, , add] = screen.getAllByRole('button', { name: '' });
    fireEvent.click(add);
    fireEvent.click(removeFirst);

    expect(await save()).toMatchObject([
      { id: 'set-2', set_number: 1, team_a_score: 11 },
      { set_number: 2, team_a_score: 0, team_b_score: 0 },
    ]);
  });

  test('saves spezi points as their own set', async () => {
    render(<ReportSetsDialog payload={payload} open onClose={vi.fn()} />);

    fireEvent.click(screen.getByRole('checkbox', { name: 'Spezi-Punkte erfassen' }));
    type(3, '3');
    fireEvent.click(screen.getByRole('checkbox', { name: 'Spezi-Satz zugesprochen' }));

    expect((await save())[1]).toMatchObject({
      type: 'spezi',
      match: 'match-1',
      team_a_score: 0,
      team_b_score: 3,
      set_awarded: true,
    });
  });

  test('switching spezi points off removes their set', async () => {
    const speziSet = { ...existingSet, id: 'spezi-1', type: 'spezi', team_a_score: 3, set_awarded: true } as MatchSet;
    render(<ReportSetsDialog payload={{ ...payload, sets: [existingSet, speziSet] }} open onClose={vi.fn()} />);

    fireEvent.click(screen.getByRole('checkbox', { name: 'Spezi-Punkte erfassen' }));

    expect(await save()).toMatchObject([{ id: 'set-1' }]);
  });
});
