import { Badge } from '@/components/ui/badge';
import { useTranslation } from 'react-i18next';
import type { Exception } from '../types';

/** "External" / "Legionnaire" next to a player's name. */
export const ExceptionBadges = ({ exceptions }: { exceptions: Exception[] }) => {
  const { t } = useTranslation();
  return exceptions.map((exception) => (
    <Badge key={exception} variant="warning">
      {t(`bundesliga.quota.${exception}.flag`)}
    </Badge>
  ));
};
