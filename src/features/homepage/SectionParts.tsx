import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { AlertCircle, ChevronRight } from 'lucide-react';
import { useTranslation } from 'react-i18next';

/** Heading of a home section; with `onSeeAll` a link to the section's own page. */
export const SectionHeader = ({ title, onSeeAll }: { title: string; onSeeAll?: () => void }) => {
  const { t } = useTranslation();
  return (
    <div className="flex items-center justify-between px-2">
      <h2 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{title}</h2>
      {onSeeAll && (
        <Button variant="ghost" size="sm" onClick={onSeeAll}>
          {t('home.seeAll')}
          <ChevronRight />
        </Button>
      )}
    </div>
  );
};

const messageBox = 'flex items-center gap-2 rounded-xl border border-dashed p-4 text-sm';

/** Stands in for a section's content when there is none. */
export const SectionEmpty = ({ message }: { message: string }) => (
  <div className={cn(messageBox, 'text-muted-foreground')}>
    <span className="flex-1">{message}</span>
  </div>
);

/** Stands in for a section's content when it could not be loaded. */
export const SectionError = ({ message, onRetry }: { message: string; onRetry: () => void }) => {
  const { t } = useTranslation();
  return (
    <div className={cn(messageBox, 'border-destructive/50 text-destructive')}>
      <AlertCircle className="size-4 shrink-0" />
      <span className="flex-1">{message}</span>
      <Button variant="outline" size="sm" onClick={onRetry}>
        {t('challenge.list.retry')}
      </Button>
    </div>
  );
};
