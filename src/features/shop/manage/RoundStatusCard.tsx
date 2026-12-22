import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import { useDialogs } from '@/contexts/DialogsProvider';
import { ShopGroup, ShopRound } from '@/repository/ShopRepository';
import { useUpdateShopRound } from '@/tanstack/shop';
import { Lock, LucideIcon, PackageCheck, RotateCcw, Send } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { ShopRoundDialog } from '../dialogs/ShopRoundDialog';
import { roundState } from '../shopForm';
import { RoundBadge, useDeadline } from '../ShopParts';

/** Deadline and state of a group order, with the button for its next step: open, close, goods arrived. */
export const RoundStatusCard = ({
  round,
  group,
  hasItems,
}: {
  round: ShopRound;
  group: ShopGroup;
  hasItems: boolean;
}) => {
  const { t } = useTranslation();
  const deadline = useDeadline();
  const dialogs = useDialogs();
  const updateRound = useUpdateShopRound();
  const state = roundState(round);

  /** Asks first, then notes the time of the step, which moves the round into its next state. */
  const takeStep = async (
    step: 'opened_at' | 'closed_at' | 'arrived_at',
    texts: { question: string; consequence: string; button: string; done: string }
  ) => {
    const confirmed = await dialogs.confirm(texts.question, { message: texts.consequence, okText: texts.button });
    if (!confirmed) return;
    updateRound.mutate(
      { id: round.id, [step]: new Date().toISOString() },
      { onSuccess: () => toast.success(texts.done) }
    );
  };

  const openRound = () => {
    const deadlinePassed = new Date(round.closes_at).getTime() <= Date.now();
    if (deadlinePassed) {
      dialogs.open(ShopRoundDialog, { round, groups: [group] });
      return;
    }
    takeStep('opened_at', {
      question: t('shop.rounds.openConfirm'),
      consequence: t('shop.rounds.openDescription'),
      button: t('shop.rounds.open'),
      done: t('shop.rounds.opened'),
    });
  };

  const closeRound = () =>
    takeStep('closed_at', {
      question: t('shop.rounds.closeConfirm'),
      consequence: t('shop.rounds.closeDescription'),
      button: t('shop.rounds.close'),
      done: t('shop.rounds.closed'),
    });

  const markArrived = () =>
    takeStep('arrived_at', {
      question: t('shop.rounds.arrivedConfirm'),
      consequence: t('shop.rounds.arrivedDescription'),
      button: t('shop.rounds.arrived'),
      done: t('shop.rounds.arrivedDone'),
    });

  const isSaving = updateRound.isPending;

  return (
    <section className="flex flex-col gap-3 rounded-xl border bg-card p-4">
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold">{t('shop.round.deadline', { date: deadline(round.closes_at) })}</p>
          <p className="text-xs text-muted-foreground">{t(`shop.rounds.stateHint.${state}`)}</p>
        </div>
        <RoundBadge round={round} />
      </div>
      {state === 'draft' && (
        <>
          <Button disabled={!hasItems || isSaving} onClick={openRound}>
            <StepIcon icon={Send} isSaving={isSaving} />
            {t('shop.rounds.open')}
          </Button>
          {!hasItems && <p className="text-xs text-muted-foreground">{t('shop.rounds.needsItems')}</p>}
        </>
      )}
      {state === 'open' && (
        <Button variant="outline" disabled={isSaving} onClick={closeRound}>
          <StepIcon icon={Lock} isSaving={isSaving} />
          {t('shop.rounds.close')}
        </Button>
      )}
      {state === 'closed' && (
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <Button disabled={isSaving} onClick={markArrived}>
            <StepIcon icon={PackageCheck} isSaving={isSaving} />
            {t('shop.rounds.arrived')}
          </Button>
          <Button
            variant="outline"
            onClick={() => dialogs.open(ShopRoundDialog, { round, groups: [group], reopen: true })}
          >
            <RotateCcw />
            {t('shop.rounds.reopen')}
          </Button>
        </div>
      )}
    </section>
  );
};

const StepIcon = ({ icon: Icon, isSaving }: { icon: LucideIcon; isSaving: boolean }) =>
  isSaving ? <Spinner /> : <Icon />;
