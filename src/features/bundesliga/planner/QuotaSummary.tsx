import { AlertTriangle } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { type Quota, REQUIRED_PERCENT } from '../quota';

/** The league's 70 % rules for one encounter: a big red box per broken rule, a quiet count for the others. */
export const QuotaSummary = ({ quotas }: { quotas: Quota[] }) => {
  const kept = quotas.filter((quota) => !quota.isBroken);
  return (
    <>
      {quotas
        .filter((quota) => quota.isBroken)
        .map((quota) => (
          <BrokenQuota key={quota.exception} quota={quota} />
        ))}
      {kept.length > 0 && (
        <div className="flex flex-col gap-1 rounded-md bg-muted px-3 py-2 text-sm">
          {kept.map((quota) => (
            <QuotaCount key={quota.exception} quota={quota} />
          ))}
        </div>
      )}
    </>
  );
};

const BrokenQuota = ({ quota }: { quota: Quota }) => {
  const { t } = useTranslation();
  const { exception, exceptionPlayers, maxExceptions } = quota;
  return (
    <div
      role="alert"
      className="flex flex-col gap-1 rounded-md border-2 border-destructive bg-destructive/10 p-3 text-sm text-destructive"
    >
      <p className="flex items-center gap-1.5 text-base font-semibold">
        <AlertTriangle className="size-5 shrink-0" />
        {t(`bundesliga.quota.${exception}.brokenTitle`)}
      </p>
      <p>
        {t(`bundesliga.quota.${exception}.broken`, { ...shareOf(quota), required: REQUIRED_PERCENT })}{' '}
        {t(`bundesliga.quota.${exception}.max`, { count: maxExceptions })}
      </p>
      <p className="text-xs">
        {t(`bundesliga.quota.${exception}.flag`)}: {exceptionPlayers.map((player) => player.name).join(', ')}
      </p>
    </div>
  );
};

const QuotaCount = ({ quota }: { quota: Quota }) => {
  const { t } = useTranslation();
  return (
    <p className="flex items-center justify-between gap-2">
      <span>{t(`bundesliga.quota.${quota.exception}.countLabel`)}</span>
      <span className="font-semibold">
        {quota.playerCount === 0 ? '—' : t('bundesliga.quota.count', shareOf(quota))}
      </span>
    </p>
  );
};

/** The players who are no exception, as a count and a rounded percentage. */
const shareOf = ({ playerCount, exceptionPlayers }: Quota) => {
  const regular = playerCount - exceptionPlayers.length;
  return { regular, total: playerCount, percent: Math.round((regular / playerCount) * 100) };
};
