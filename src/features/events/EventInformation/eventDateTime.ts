import { differenceInMinutes, isSameDay } from 'date-fns';
import { TFunction } from 'i18next';

/** Texts of the event hero's two date/time columns: date over weekday, time over duration. */
export const eventDateTimeLabels = (start: Date, end: Date | null, lang: string | undefined, t: TFunction) => {
  const time = new Intl.DateTimeFormat(lang, { hour: '2-digit', minute: '2-digit' });
  const day = new Intl.DateTimeFormat(lang, { day: 'numeric', month: 'short' });
  const multiDay = end !== null && !isSameDay(start, end);
  const weekday = new Intl.DateTimeFormat(lang, { weekday: multiDay ? 'short' : 'long' });

  const duration = (minutes: number) => {
    const h = Math.floor(minutes / 60);
    const m = minutes % 60;
    if (h === 0) return t('events.information.durationMinutes', { m });
    return m === 0
      ? t('events.information.durationHours', { h })
      : t('events.information.durationHoursMinutes', { h, m });
  };

  return {
    date: multiDay ? day.formatRange(start, end) : day.format(start),
    weekday: multiDay ? `${weekday.format(start)} – ${weekday.format(end)}` : weekday.format(start),
    time: end ? `${time.format(start)} – ${time.format(end)}` : time.format(start),
    duration: end ? duration(differenceInMinutes(end, start)) : t('events.information.openEnd'),
  };
};
