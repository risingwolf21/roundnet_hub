import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogBody,
  DialogClose,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Field, FieldContent, FieldDescription, FieldLabel } from '@/components/ui/field';
import { Item, ItemContent, ItemHeader, ItemTitle } from '@/components/ui/item';
import { Switch } from '@/components/ui/switch';
import { DialogProps, useDialogs } from '@/contexts/DialogsProvider';
import { userErrorMessage } from '@/lib/userError';
import { useCreateMatch, usePlayers } from '@/tanstack/games';
import { captureException } from '@sentry/react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { useGrants } from '../auth/GrantsContext';
import {
  createMatchForm,
  findProblem,
  MatchForm,
  NO_SPEZI_POINTS,
  PlayerSlot as Slot,
  toNewMatch,
} from './reportScore/matchForm';
import { SelectablePlayer } from './reportScore/player';
import { PlayerSlot } from './reportScore/PlayerSlot';
import { SelectPlayerDialog } from './reportScore/SelectPlayerDialog';
import { SetsEditor } from './SetsEditor';
import { SpeziFields } from './SpeziFields';

/**
 * The form to enter a match that was played, on its own or for an event. The signed-in user is always the first player.
 * `reportScore/` holds the player picker, and `matchForm.ts` there what must be filled in and what is saved.
 */
const ReportScore = ({ open, onClose, payload }: DialogProps<{ eventId?: string }>) => {
  const { t } = useTranslation();
  const { user } = useGrants();
  const createMatch = useCreateMatch();
  const { data: available, isLoading } = usePlayers(user);

  const [enteredForm, setForm] = useState<MatchForm>(createMatchForm);
  const changeForm = (changes: Partial<MatchForm>) => setForm((current) => ({ ...current, ...changes }));

  const me = available?.me ?? null;
  const form = me ? { ...enteredForm, players: { ...enteredForm.players, player1a: me } } : enteredForm;

  const save = () => {
    const problem = findProblem(form, t);
    if (problem) {
      toast.error(problem);
      return;
    }
    createMatch.mutate(toNewMatch(form, user.id, payload?.eventId), {
      onSuccess: () => onClose(),
      onError: (error) => {
        captureException(error);
        toast.error(userErrorMessage(error, 'errors.mutation'));
      },
    });
  };

  return (
    <Dialog open={open} onOpenChange={(isOpen) => !isOpen && onClose()}>
      <DialogContent variant="fullscreen">
        <DialogHeader variant="appbar">
          <DialogTitle className="flex-1">{t('games.report.title')}</DialogTitle>
          <DialogClose />
        </DialogHeader>
        <DialogBody>
          <div className="flex flex-col w-full gap-2">
            <PlayersSection
              players={form.players}
              available={available?.players ?? []}
              loading={isLoading}
              isFirstFixed={!!me}
              onChange={(players) => changeForm({ players })}
            />
            <div className="flex flex-col gap-2">
              <Item variant="outline">
                <ItemHeader>
                  <ItemTitle>{t('games.sets')}</ItemTitle>
                </ItemHeader>
                <ItemContent>
                  <SetsEditor
                    sets={form.sets}
                    onChange={(sets) => changeForm({ sets })}
                    itemClassName="p-0 pb-2"
                    rowClassName="gap-2"
                  />
                </ItemContent>
              </Item>
              <Item variant="outline">
                <ItemContent>
                  <div className="flex flex-col gap-3 w-full">
                    <SpeziFields
                      idPrefix="spezi"
                      labelA={t('matches.spezi.teamA')}
                      labelB={t('matches.spezi.teamB')}
                      enabled={form.speziEnabled}
                      onEnabledChange={(speziEnabled) => changeForm({ speziEnabled, spezi: NO_SPEZI_POINTS })}
                      points={form.spezi}
                      onPointsChange={(changes) => changeForm({ spezi: { ...form.spezi, ...changes } })}
                      rowClassName="gap-4"
                    />
                  </div>
                </ItemContent>
              </Item>
              <SwitchRow
                id="switch-index"
                label={t('games.index')}
                description={t('games.report.ratingDescription')}
                checked={form.isRated}
                onChange={(isRated) => changeForm({ isRated })}
              />
              <SwitchRow
                id="switch-public"
                label={t('games.report.visibility')}
                description={t('games.report.visibilityDescription')}
                checked={form.isPublic}
                onChange={(isPublic) => changeForm({ isPublic })}
              />
            </div>
          </div>
        </DialogBody>
        <DialogFooter variant="fullscreen">
          <div className="flex w-full justify-even gap-4">
            <DialogClose render={<Button variant="outline">{t('common.cancel')}</Button>} />
            <Button onClick={save}>{t('common.save')}</Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

/** Team A on the left, team B on the right. */
const PlayersSection = ({
  players,
  available,
  loading,
  isFirstFixed,
  onChange,
}: {
  players: MatchForm['players'];
  available: SelectablePlayer[];
  loading: boolean;
  /** The signed-in user enters their own match, so their place can't be changed. */
  isFirstFixed: boolean;
  onChange: (players: MatchForm['players']) => void;
}) => {
  const { t } = useTranslation();
  const dialogs = useDialogs();

  const pick = async (slot: Slot) => {
    const selectedPlayers = Object.values(players).filter((player) => player !== null);
    const picked = await dialogs.open(SelectPlayerDialog, { players: available, selectedPlayers });
    if (picked) onChange({ ...players, [slot]: picked });
  };

  const renderSlot = (slot: Slot, label: string) => {
    const isFixed = slot === 'player1a' && isFirstFixed;
    return (
      <div className="font-bold flex-1 min-w-0">
        <PlayerSlot
          player={players[slot]}
          label={label}
          loading={loading}
          onPick={isFixed ? undefined : () => pick(slot)}
          onRemove={slot === 'player1a' ? undefined : () => onChange({ ...players, [slot]: null })}
        />
      </div>
    );
  };

  return (
    <>
      <div className="flex flex-row w-full px-2 gap-2">
        <div className="font-bold flex-1">{t('games.report.teamA')}</div>
        <div className="font-bold flex-1">{t('games.report.teamB')}</div>
      </div>
      <div className="flex flex-row w-full gap-2">
        {renderSlot('player1a', t('games.report.player1'))}
        {renderSlot('player1b', t('games.report.player1'))}
      </div>
      <div className="flex flex-row w-full gap-2">
        {renderSlot('player2a', t('games.report.player2'))}
        {renderSlot('player2b', t('games.report.player2'))}
      </div>
    </>
  );
};

const SwitchRow = ({
  id,
  label,
  description,
  checked,
  onChange,
}: {
  id: string;
  label: string;
  description: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) => (
  <Item variant="outline">
    <ItemContent>
      <Field orientation="horizontal">
        <FieldContent>
          <FieldLabel htmlFor={id}>{label}</FieldLabel>
          <FieldDescription>{description}</FieldDescription>
        </FieldContent>
        <Switch id={id} checked={checked} onCheckedChange={onChange} />
      </Field>
    </ItemContent>
  </Item>
);

export default ReportScore;
