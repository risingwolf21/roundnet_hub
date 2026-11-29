import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, test, vi } from 'vitest';
import { EncounterEditor } from '@/features/bundesliga/components/EncounterEditor';
import { validateEncounter, toPlayerMap } from '@/features/bundesliga/lineup';
import { emptyLineup, type Lineup, type Player } from '@/features/bundesliga/types';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string, o?: Record<string, unknown>) => (o ? `${key} ${JSON.stringify(o)}` : key) }),
}));
vi.mock('i18next', () => ({ t: (key: string) => key }));

const P = (id: string, gender: Player['gender'], rgIndex: number): Player => ({ id, name: id, gender, rgIndex, teamId: 'own' });
const mine = [P('m1', 'male', 1200), P('m2', 'male', 1100), P('m3', 'male', 1000), P('m4', 'male', 900)];

const renderEditor = (lineup: Lineup, onChange = vi.fn()) => {
  render(
    <EncounterEditor
      opponent={{ id: 'b', name: 'Gegner', players: [] }}
      myPlayers={mine}
      opponentPlayers={[]}
      lineup={lineup}
      opponentLineup={emptyLineup()}
      issues={validateEncounter(lineup, toPlayerMap(mine))}
      opponentIssues={[]}
      onChange={onChange}
      onOpponentChange={vi.fn()}
    />
  );
  return onChange;
};

describe('EncounterEditor', () => {
  test('a stronger Open 2 gets a button that swaps it with Open 1', async () => {
    const onChange = renderEditor({ ...emptyLineup(), open1: ['m3', 'm4'], open2: ['m1', 'm2'] });
    await userEvent.click(screen.getByRole('button', { name: /bundesliga\.swapBoards .*Open 1.*Open 2/ }));
    expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ open1: ['m1', 'm2'], open2: ['m3', 'm4'] }));
  });

  test('no swap button while the order is right', () => {
    renderEditor({ ...emptyLineup(), open1: ['m1', 'm2'], open2: ['m3', 'm4'] });
    expect(screen.queryByRole('button', { name: /bundesliga\.swapBoards/ })).not.toBeInTheDocument();
  });
});
