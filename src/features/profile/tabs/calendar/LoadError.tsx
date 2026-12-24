import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { useTranslation } from 'react-i18next';

/** A part of the calendar section that could not be loaded, with a retry button. */
export const LoadError = ({ title, onRetry }: { title: string; onRetry: () => void }) => {
  const { t } = useTranslation();
  return (
    <Alert variant={'warning'}>
      <AlertTitle>{title}</AlertTitle>
      <AlertDescription>
        <Button variant={'outline'} size={'sm'} onClick={() => onRetry()}>
          {t('profile.calendar.retry')}
        </Button>
      </AlertDescription>
    </Alert>
  );
};
