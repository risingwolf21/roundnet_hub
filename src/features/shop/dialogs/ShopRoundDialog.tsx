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
    round && !reopen
      ? new Date(round.closes_at)
      : set(addDays(new Date(), 14), { hours: 20, minutes: 0, seconds: 0, milliseconds: 0 })
  );
  const [submitted, setSubmitted] = useState(false);
  // Checked on submit: "in the future" depends on the clock.
  const [past, setPast] = useState(false);

  const errors = { name: name.trim().length === 0, closesAt: past };
  const title = reopen
    ? t('shop.rounds.reopenTitle')
    : round
      ? t('shop.rounds.editTitle')
      : t('shop.rounds.createTitle');

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (save.isPending) return;
    setSubmitted(true);
    const isPast = closesAt.getTime() <= Date.now();
    setPast(isPast);
    if (errors.name || isPast) return;
    try {
      const id = await save.mutateAsync({
        id: round?.id,
        reopen,
        draft: { group, name: name.trim(), closes_at: closesAt.toISOString() },
      });
      toast.success(reopen ? t('shop.rounds.reopened') : round ? t('shop.rounds.saved') : t('shop.rounds.created'));
      onClose(id);
    } catch {
      // The mutation cache shows the error toast; the form stays open.
    }
  };

  return (
    <Dialog open={open} onOpenChange={(isOpen) => !isOpen && onClose(null)}>
      <DialogContent
        variant="fullscreen"
        className="md:inset-auto md:top-1/2 md:left-1/2 md:h-auto md:w-[min(calc(100%-3rem),32rem)] md:-translate-x-1/2 md:-translate-y-1/2 md:overflow-hidden md:rounded-xl md:ring-1 md:ring-foreground/10"
      >
        <DialogHeader variant="appbar">
          <DialogTitle className="flex-1">{title}</DialogTitle>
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
                    options={groups.map((g) => ({ value: g.group, label: g.name }))}
                  />
                </Field>
              )}
              <Field className="gap-1.5" data-invalid={submitted && errors.name}>
                <FieldLabel htmlFor="shop-round-name">{t('shop.rounds.name')}</FieldLabel>
                <Input
                  id="shop-round-name"
                  placeholder={t('shop.rounds.namePlaceholder')}
                  maxLength={80}
                  aria-invalid={submitted && errors.name}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
                {submitted && errors.name && <FieldHint error>{t('shop.form.nameRequired')}</FieldHint>}
              </Field>
              <div className="grid grid-cols-[minmax(0,3fr)_minmax(0,2fr)] gap-2">
                <Field className="gap-1.5" data-invalid={submitted && errors.closesAt}>
                  <FieldLabel htmlFor="shop-round-date">{t('shop.rounds.closesOn')}</FieldLabel>
                  <DatePicker
                    id="shop-round-date"
                    className="w-full"
                    value={closesAt}
                    onValueChange={(date) =>
                      date && setClosesAt(set(date, { hours: closesAt.getHours(), minutes: closesAt.getMinutes() }))
                    }
                  />
                </Field>
                <Field className="gap-1.5" data-invalid={submitted && errors.closesAt}>
                  <FieldLabel htmlFor="shop-round-time">{t('shop.rounds.closesAt')}</FieldLabel>
                  <TimePicker
                    id="shop-round-time"
                    className="!w-full"
                    value={closesAt}
                    onValueChange={(date) => date && setClosesAt(date)}
                  />
                </Field>
              </div>
              {submitted && errors.closesAt ? (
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
            {reopen ? t('shop.rounds.reopen') : round ? t('shop.form.save') : t('shop.rounds.create')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
