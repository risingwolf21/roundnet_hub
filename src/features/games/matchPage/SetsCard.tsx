import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useDialogs } from '@/contexts/DialogsProvider';
import { cn } from '@/lib/utils';
import { Pencil } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { ReportSetsDialog } from '../dialogs/ReportSetsDialog';
import { Match, resultOf } from './match';
import { MatchCard } from './MatchCard';

/** The score of every set and the spezi points, which can be changed with `canEdit`. */
export const SetsCard = ({ match, canEdit }: { match: Match; canEdit: boolean }) => {
  const { t } = useTranslation();
  const dialogs = useDialogs();
  const { sets, speziSet } = resultOf(match);

  const editScores = () =>
    dialogs.open(ReportSetsDialog, {
      matchId: match.id,
      team_a_name: match.team_a_name ?? '',
      team_b_name: match.team_b_name ?? '',
      sets: match.sets,
    });

  return (
    <MatchCard
      title={t('games.sets')}
      action={
        canEdit && (
          <Button variant="outline" size="sm" onClick={editScores}>
            <Pencil />
            {t('games.information.editScores')}
          </Button>
        )
      }
    >
      {sets.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t('games.information.noScores')}</p>
      ) : (
        <ScoreTable match={match} />
      )}
      {speziSet && (
        <div className="flex items-center justify-between gap-2 border-t pt-3 text-sm">
          <div className="flex items-center gap-2">
            <span className="font-medium">Spezi</span>
            {speziSet.set_awarded && <Badge variant="success">{t('games.information.awarded')}</Badge>}
          </div>
          <span className="font-semibold tabular-nums">
            {speziSet.team_a_score} : {speziSet.team_b_score}
          </span>
        </div>
      )}
    </MatchCard>
  );
};

/** One row per team, one column per set. */
const ScoreTable = ({ match }: { match: Match }) => {
  const { t } = useTranslation();
  const { sets, winner } = resultOf(match);
  const teams = [
    {
      side: 'a',
      name: match.team_a_name,
      scores: sets.map((set) => ({ id: set.id, own: set.team_a_score, other: set.team_b_score })),
    },
    {
      side: 'b',
      name: match.team_b_name,
      scores: sets.map((set) => ({ id: set.id, own: set.team_b_score, other: set.team_a_score })),
    },
  ];
  const highlight = (won: boolean) => (won ? 'font-bold' : 'text-muted-foreground');

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm tabular-nums">
        <thead>
          <tr className="text-xs text-muted-foreground">
            <th className="w-full py-1 text-left font-normal" />
            {sets.map((set) => (
              <th key={set.id} className="px-3 py-1 text-center font-normal whitespace-nowrap">
                {t('games.information.setNumber', { number: set.set_number })}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {teams.map(({ side, name, scores }) => (
            <tr key={side} className="border-t">
              <td className={cn('max-w-0 truncate py-2 pr-2', highlight(winner === side))}>{name}</td>
              {scores.map(({ id, own, other }) => (
                <td key={id} className={cn('px-3 py-2 text-center', highlight(own > other))}>
                  {own}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};
