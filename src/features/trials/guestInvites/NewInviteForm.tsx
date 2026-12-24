import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import { Stepper, ToggleRow } from '@/features/events/dialogs/EventFormParts';
import type { NewTrialInvite } from '@/repository/TrialRepository';
import { formatDateToDatabase } from '@/utils';
import { addDays, endOfDay } from 'date-fns';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useDayFormat } from './useDayFormat';

type InviteSettings = Omit<NewTrialInvite, 'group'>;
type Draft = { eventLimit: number; limited: boolean; days: number; maxUses: number };

const DEFAULT_DRAFT: Draft = { eventLimit: 3, limited: false, days: 14, maxUses: 10 };

type Props = {
  creating: boolean;
  onCancel: () => void;
  onCreate: (settings: InviteSettings) => void;
};

export const NewInviteForm = ({ creating, onCancel, onCreate }: Props) => {
  const { t } = useTranslation();
  const [draft, setDraft] = useState(DEFAULT_DRAFT);
  const change = (changes: Partial<Draft>) => setDraft((current) => ({ ...current, ...changes }));

  return (
    <div className="flex flex-col gap-4 rounded-lg border bg-muted/30 p-3">
      <div className="min-w-0">
        <div className="text-sm font-medium">{t('trials.links.eventLimit')}</div>
        <div className="text-xs text-muted-foreground">{t('trials.links.eventLimitHint')}</div>
      </div>
      <Stepper
        label={t('trials.links.eventLimit')}
        min={1}
        value={draft.eventLimit}
        onChange={(eventLimit) => change({ eventLimit })}
      />
      <ToggleRow
        id="trial-link-limited"
        title={t('trials.links.limit')}
        description={t('trials.links.limitHint')}
        checked={draft.limited}
        onCheckedChange={(limited) => change({ limited })}
      >
        <LimitFields draft={draft} onChange={change} />
      </ToggleRow>
      <p className="text-xs text-muted-foreground">{t('trials.links.endsHint', { count: draft.eventLimit })}</p>
      <div className="flex gap-2">
        <Button variant="outline" className="flex-1" onClick={onCancel}>
          {t('common.cancel')}
        </Button>
        <Button className="flex-1" disabled={creating} onClick={() => onCreate(inviteSettings(draft))}>
          {creating && <Spinner />}
          {t('trials.links.create')}
        </Button>
      </div>
    </div>
  );
};

/** Without the limit switch a link has no end; with it, it works until the end of the last day. */
const inviteSettings = ({ eventLimit, limited, days, maxUses }: Draft): InviteSettings => ({
  event_limit: eventLimit,
  expires_at: limited ? formatDateToDatabase(endOfDay(addDays(new Date(), days))) : null,
  max_uses: limited ? maxUses : null,
});

const LimitFields = ({ draft, onChange }: { draft: Draft; onChange: (changes: Partial<Draft>) => void }) => {
  const { t } = useTranslation();
  const formatDay = useDayFormat();
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <div className="text-sm font-medium">{t('trials.links.validDays')}</div>
        <Stepper
          label={t('trials.links.validDays')}
          min={1}
          value={draft.days}
          onChange={(days) => onChange({ days })}
        />
        <div className="text-xs text-muted-foreground">
          {t('trials.links.validUntil', { date: formatDay(addDays(new Date(), draft.days)) })}
        </div>
      </div>
      <div className="flex flex-col gap-1">
        <div className="text-sm font-medium">{t('trials.links.maxUses')}</div>
        <Stepper
          label={t('trials.links.maxUses')}
          min={1}
          value={draft.maxUses}
          onChange={(maxUses) => onChange({ maxUses })}
        />
      </div>
    </div>
  );
};
