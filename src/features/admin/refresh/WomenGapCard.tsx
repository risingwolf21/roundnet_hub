import { ListError } from '@/components/list/ListParts';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useDialogs } from '@/contexts/DialogsProvider';
import { FieldHint } from '@/features/events/dialogs/EventFormParts';
import { errorReason } from '@/lib/userError';
import { useUpdateWomenGap, useWomenGap } from '@/tanstack/games';
import { Venus } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { TopicCard } from './RefreshParts';

const MAX_GAP = 1000;

/** The women gap of the Hub index: women start with their women index (or start level) minus this. */
export const WomenGapCard = () => {
  const { t } = useTranslation();
  const savedGap = useWomenGap();
  return (
    <TopicCard icon={Venus} title={t('admin.playerzone.womenGap')}>
      <p className="text-xs text-muted-foreground">{t('admin.playerzone.womenGapDescription')}</p>
      {savedGap.isError ? (
        <ListError
          title={t('admin.playerzone.womenGapLoadError')}
          description={t('admin.playerzone.statsErrorDescription')}
          retryLabel={t('common.retry')}
          onRetry={() => savedGap.refetch()}
        />
      ) : (
        <WomenGapForm savedGap={savedGap.data} />
      )}
    </TopicCard>
  );
};

/** `savedGap` is undefined while it loads. */
const WomenGapForm = ({ savedGap }: { savedGap: number | null | undefined }) => {
  const { t } = useTranslation();
  const dialogs = useDialogs();
  const update = useUpdateWomenGap();
  /** What the admin typed; null shows the saved gap. */
  const [typed, setTyped] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);

  const text = typed ?? String(savedGap ?? '');
  const gap = Number.parseInt(text, 10);
  const valid = Number.isInteger(gap) && gap >= 0 && gap <= MAX_GAP;
  const changed = savedGap != null && gap !== savedGap;
  const showError = submitted && !valid;

  const save = async () => {
    setSubmitted(true);
    if (!valid || !changed) return;
    // Asks first, because a new gap calculates every match again.
    if (!(await dialogs.confirm(t('admin.playerzone.womenGapConfirm', { gap })))) return;
    update.mutateAsync(gap).then(
      () => {
        setTyped(null);
        setSubmitted(false);
        toast.success(t('admin.playerzone.womenGapSaved'));
      },
      (error) => toast.error(t('admin.playerzone.womenGapError', { error: errorReason(error) }))
    );
  };

  return (
    <form
      noValidate
      className="flex items-end gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        save();
      }}
    >
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <Label htmlFor="women-gap">{t('admin.playerzone.womenGapLabel')}</Label>
        <Input
          id="women-gap"
          type="number"
          inputMode="numeric"
          min={0}
          max={MAX_GAP}
          value={text}
          disabled={savedGap === undefined || update.isPending}
          onChange={(event) => setTyped(event.target.value)}
          aria-invalid={showError}
          aria-describedby="women-gap-hint"
        />
        {showError && (
          <FieldHint error>
            <span id="women-gap-hint">{t('admin.playerzone.womenGapInvalid')}</span>
          </FieldHint>
        )}
      </div>
      <Button type="submit" variant="outline" disabled={!changed || update.isPending}>
        {t('common.save')}
      </Button>
    </form>
  );
};
