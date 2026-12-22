import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Separator } from '@/components/ui/separator';
import { DialogProps } from '@/contexts/DialogsProvider';
import { useUpsertSetsToMatch } from '@/tanstack/games';
import { captureException } from '@sentry/react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { SetsEditor } from '../SetsEditor';
import { createSet, renumber } from '../setsForm';
import { SpeziFields, SpeziPoints } from '../SpeziFields';

type ReportSetsDialogProps = {
  matchId: string;
  team_a_name: string;
  team_b_name: string;
  sets: MatchSet[] | null;
};

/** Enter or change the scores of a match. The spezi points are saved as a set of their own. */
export const ReportSetsDialog = ({
  payload: { matchId, team_a_name, team_b_name, sets: savedSets },
  open,
  onClose,
}: DialogProps<ReportSetsDialogProps, MatchSet[] | null>) => {
  const { t } = useTranslation();
  const upsertSetsToMatch = useUpsertSetsToMatch(matchId);

  const [sets, setSets] = useState<MatchSet[]>(() => {
    const savedNormalSets = (savedSets ?? []).filter((set) => set.type !== 'spezi');
    return savedNormalSets.length > 0 ? renumber(savedNormalSets) : [createSet(matchId, 1)];
  });

  const savedSpeziSet = savedSets?.find((set) => set.type === 'spezi') ?? null;
  const [speziEnabled, setSpeziEnabled] = useState(savedSpeziSet !== null);
  // Null until points are typed.
  const [speziSet, setSpeziSet] = useState(savedSpeziSet);
  const [speziSetAwarded, setSpeziSetAwarded] = useState(savedSpeziSet?.set_awarded ?? false);

  const toggleSpezi = (enabled: boolean) => {
    setSpeziEnabled(enabled);
    if (enabled) return;
    setSpeziSet(null);
    setSpeziSetAwarded(false);
  };

  const changeSpezi = ({ a, b, setAwarded }: Partial<SpeziPoints>) => {
    if (setAwarded !== undefined) setSpeziSetAwarded(setAwarded);
    if (a !== undefined) changeSpeziPoints(a, 'team_a_score');
    if (b !== undefined) changeSpeziPoints(b, 'team_b_score');
  };

  /** Emptying one input empties both: there are either spezi points for both teams or none. */
  const changeSpeziPoints = (typed: string, column: 'team_a_score' | 'team_b_score') => {
    if (typed === '') return setSpeziSet(null);
    const set = speziSet ?? createSet(matchId, sets.length + 1, 'spezi');
    setSpeziSet({ ...set, [column]: Number(typed) });
  };

  const save = () => {
    const changedSpeziSet = speziEnabled && speziSet ? [{ ...speziSet, set_awarded: speziSetAwarded }] : [];
    upsertSetsToMatch.mutate(
      { sets: [...sets, ...changedSpeziSet] },
      {
        onSuccess: (result) => onClose(result),
        onError: (error) => {
          captureException(error);
          toast.error(t('games.setsSaveError'));
        },
      }
    );
  };

  return (
    <Dialog open={open} onOpenChange={(isOpen) => !isOpen && onClose(null)}>
      <DialogContent variant="drawer">
        <DialogHeader className="p-4">
          <DialogTitle className="font-semibold">{t('games.editSets')}</DialogTitle>
        </DialogHeader>
        <div>
          <div className="w-full flex flex-row px-2">
            <div className="flex-1 px-2 text-base font-semibold">{team_a_name}</div>
            <div className="flex-1 px-2 text-base font-semibold">{team_b_name}</div>
            {/* As wide as the button that removes a set. */}
            <div className="w-[36px] flex-shrink" />
          </div>
          <SetsEditor sets={sets} onChange={setSets} matchId={matchId} />
          <Separator />
          <div className="px-4 py-3 flex flex-col gap-2">
            <SpeziFields
              idPrefix="dialog-spezi"
              labelA={team_a_name}
              labelB={team_b_name}
              enabled={speziEnabled}
              onEnabledChange={toggleSpezi}
              points={{
                a: speziSet?.team_a_score.toString() ?? '',
                b: speziSet?.team_b_score.toString() ?? '',
                setAwarded: speziSetAwarded,
              }}
              onPointsChange={changeSpezi}
              rowClassName="gap-2"
            />
          </div>
        </div>
        <DialogFooter className="p-4 m-0 border-t">
          <div className="flex w-full justify-even gap-4">
            <Button variant="outline" className="flex-1" onClick={() => onClose(null)}>
              {t('common.cancel')}
            </Button>
            <Button className="flex-1" onClick={save}>
              {t('common.save')}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
