import { Alert, AlertAction, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { AlertCircle } from 'lucide-react';
import { useTranslation } from 'react-i18next';

/** Tells admins that people wait to be let in. */
export const OpenRequestsAlert = ({ count, onReview }: { count: number; onReview: () => void }) => {
  const { t } = useTranslation();

  return (
    <Alert variant="warning">
      <AlertCircle />
      <AlertDescription>{t('groups.openRequestsAlert', { count })}</AlertDescription>
      <AlertAction>
        <Button variant="outline" size="sm" onClick={onReview}>
          {t('groups.reviewRequests')}
        </Button>
      </AlertAction>
    </Alert>
  );
};
