import { SegmentedControl } from '@/components/list/ListParts';
import { Button } from '@/components/ui/button';
import { DatePicker } from '@/components/ui/date-picker';
import {
  Dialog,
  DialogBody,
  DialogClose,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Field, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Spinner } from '@/components/ui/spinner';
import { TimePicker } from '@/components/ui/time-picker';
import { DialogProps } from '@/contexts/DialogsProvider';
import { FieldHint, FormSection } from '@/features/events/dialogs/EventFormParts';
import { ShopGroup, ShopRound } from '@/repository/ShopRepository';
import { useSaveShopRound } from '@/tanstack/shop';
import { addDays, set } from 'date-fns';
import { ClipboardList } from 'lucide-react';
import { FormEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';

const FORM_ID = 'shop-round-form';

type Payload = { round?: ShopRound; groups: ShopGroup[]; reopen?: boolean };

/** Two weeks from now at 20:00. */
const suggestedDeadline = () => set(addDays(new Date(), 14), { hours: 20, minutes: 0, seconds: 0, milliseconds: 0 });

/** The texts that depend on what the form is for. */
const useFormTexts = ({ round, reopen }: Pick<Payload, 'round' | 'reopen'>) => {
  const { t } = useTranslation();
  if (reopen) {
    return { title: t('shop.rounds.reopenTitle'), button: t('shop.rounds.reopen'), saved: t('shop.rounds.reopened') };
  }
  if (round) {
    return { title: t('shop.rounds.editTitle'), button: t('shop.form.save'), saved: t('shop.rounds.saved') };
  }
  return { title: t('shop.rounds.createTitle'), button: t('shop.rounds.create'), saved: t('shop.rounds.created') };
};

/** Creates a group order round, changes its name and deadline, or opens a closed one again with a new deadline. */
export const ShopRoundDialog = ({
  payload: { round, groups, reopen },
  open,
  onClose,
}: DialogProps<Payload, string>) => {
  const { t } = useTranslation();
  const save = useSaveShopRound();
  const [group, setGroup] = useState(round?.group ?? groups[0]?.group ?? '');
  const [name, setName] = useState(round?.name ?? '');
  const [closesAt, setClosesAt] = useState<Date>(() =>
    round && !reopen ? new Date(round.closes_at) : suggestedDeadline()
  );
  const [submitted, setSubmitted] = useState(false);
  // Checked on submit: "in the future" depends on the clock.
  const [isDeadlinePast, setIsDeadlinePast] = useState(false);
  const texts = useFormTexts({ round, reopen });

  const isNameMissing = name.trim().length === 0;
  const showNameError = submitted && isNameMissing;

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (save.isPending) return;
    setSubmitted(true);
    const isPast = closesAt.getTime() <= Date.now();
    setIsDeadlinePast(isPast);
    if (isNameMissing || isPast) return;
    try {
      const id = await save.mutateAsync({
        id: round?.id,
        reopen,
        draft: { group, name: name.trim(), closes_at: closesAt.toISOString() },
      });
      toast.success(texts.saved);
      onClose(id);
    } catch {
      // The mutation cache shows the error toast; the form stays open.
    }
  };

  const changeDay = (day: Date | undefined) => {
    if (day) setClosesAt(set(day, { hours: closesAt.getHours(), minutes: closesAt.getMinutes() }));
  };

  return (
    <Dialog open={open} onOpenChange={(isOpen) => !isOpen && onClose(null)}>
      <DialogContent
        variant="fullscreen"
        className="md:inset-auto md:top-1/2 md:left-1/2 md:h-auto md:w-[min(calc(100%-3rem),32rem)] md:-translate-x-1/2 md:-translate-y-1/2 md:overflow-hidden md:rounded-xl md:ring-1 md:ring-foreground/10"
      >
        <DialogHeader variant="appbar">
          <DialogTitle className="flex-1">{texts.title}</DialogTitle>
          <DialogClose />
        </DialogHeader>
        <DialogBody className="bg-muted/30 p-0">
          <form id={FORM_ID} onSubmit={handleSubmit} noValidate className="flex flex-col gap-3 p-3 pb-6">
            <FormSection icon={ClipboardList} title={t('shop.rounds.basics')}>
              {!round && groups.length > 1 && (
                <Field className="gap-1.5">
                  <FieldLabel>{t('shop.form.group')}</FieldLabel>
                  <SegmentedControl
                    ariaLabel={t('shop.form.group')}
                    value={group}
                    onChange={setGroup}
                    options={groups.map((option) => ({ value: option.group, label: option.name }))}
                  />
                </Field>
              )}
              <Field className="gap-1.5" data-invalid={showNameError}>
                <FieldLabel htmlFor="shop-round-name">{t('shop.rounds.name')}</FieldLabel>
                <Input
                  id="shop-round-name"
                  placeholder={t('shop.rounds.namePlaceholder')}
                  maxLength={80}
                  aria-invalid={showNameError}
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                />
                {showNameError && <FieldHint error>{t('shop.form.nameRequired')}</FieldHint>}
              </Field>
              <div className="grid grid-cols-[minmax(0,3fr)_minmax(0,2fr)] gap-2">
                <Field className="gap-1.5" data-invalid={isDeadlinePast}>
                  <FieldLabel htmlFor="shop-round-date">{t('shop.rounds.closesOn')}</FieldLabel>
                  <DatePicker id="shop-round-date" className="w-full" value={closesAt} onValueChange={changeDay} />
                </Field>
                <Field className="gap-1.5" data-invalid={isDeadlinePast}>
                  <FieldLabel htmlFor="shop-round-time">{t('shop.rounds.closesAt')}</FieldLabel>
                  <TimePicker
                    id="shop-round-time"
                    className="!w-full"
                    value={closesAt}
                    onValueChange={(date) => date && setClosesAt(date)}
                  />
                </Field>
              </div>
              {isDeadlinePast ? (
                <FieldHint error>{t('shop.rounds.deadlinePast')}</FieldHint>
              ) : (
                <FieldHint>{t('shop.rounds.deadlineHint')}</FieldHint>
              )}
            </FormSection>
          </form>
        </DialogBody>
        <DialogFooter variant="fullscreen">
          <Button type="submit" form={FORM_ID} size="lg" className="w-full" disabled={save.isPending}>
            {save.isPending && <Spinner />}
            {texts.button}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
