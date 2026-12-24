import { useTranslation } from 'react-i18next';

/** Formats a day as in "24. Dez.". */
export const useDayFormat = () => {
  const { i18n } = useTranslation();
  const format = new Intl.DateTimeFormat(i18n.resolvedLanguage, { day: 'numeric', month: 'short' });
  return (date: Date) => format.format(date);
};
