import { Skeleton } from '@/components/ui/skeleton';
import { AlertCircle } from 'lucide-react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

/** A number with a label below. */
export const StatTile = ({ label, value, extra }: { label: string; value: ReactNode; extra?: ReactNode }) => (
  <div className="flex flex-col items-center rounded-lg bg-muted px-2 py-3 text-center">
    <span className="flex items-center gap-1.5 text-xl font-bold tabular-nums">
      {value}
      {extra}
    </span>
    <span className="text-xs text-muted-foreground">{label}</span>
  </div>
);

export const StatTilesSkeleton = () => (
  <div className="grid grid-cols-3 gap-2">
    <Skeleton className="h-[74px] rounded-lg" />
    <Skeleton className="h-[74px] rounded-lg" />
    <Skeleton className="h-[74px] rounded-lg" />
  </div>
);

export const SectionError = ({ label }: { label: string }) => {
  const { t } = useTranslation();
  return (
    <div className="flex items-center gap-2 rounded-xl border border-destructive/20 bg-card p-3 text-sm text-muted-foreground">
      <AlertCircle className="size-4 shrink-0 text-destructive/70" />
      {t('profile.dialog.loadFailed', { label })}
    </div>
  );
};
