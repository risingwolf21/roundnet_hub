import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';

/** Formats an amount in euros in the user's language. */
export const useMoneyFormat = () => {
  const { i18n } = useTranslation();
  return useMemo(() => {
    const format = new Intl.NumberFormat(i18n.resolvedLanguage, { style: 'currency', currency: 'EUR' });
    return (amount: number) => format.format(amount);
  }, [i18n.resolvedLanguage]);
};
