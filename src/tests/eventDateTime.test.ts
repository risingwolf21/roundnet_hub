import { describe, expect, it } from 'vitest';
import { TFunction } from 'i18next';
import de from '@/translation/locales/translation.de.json';
import { eventDateTimeLabels } from '@/features/events/EventInformation/eventDateTime';

// Minimal t: looks the key up in the German file and fills {{placeholders}}.
const t = ((key: string, vars: Record<string, unknown> = {}) => {
  const text = key.split('.').reduce<unknown>((o, k) => (o as Record<string, unknown>)[k], de) as string;
  return text.replace(/\{\{(\w+)\}\}/g, (_, v) => String(vars[v]));
}) as unknown as TFunction;

describe('eventDateTimeLabels', () => {
  it('shows a one-day event as short date over weekday and time range over duration', () => {
    expect(eventDateTimeLabels(new Date(2026, 11, 9, 18, 30), new Date(2026, 11, 9, 20, 30), 'de', t)).toEqual({
      date: '9. Dez.',
      weekday: 'Mittwoch',
      time: '18:30 – 20:30',
      duration: '2 Std.',
    });
  });

  it('shows hours and minutes for an uneven duration', () => {
    expect(eventDateTimeLabels(new Date(2026, 8, 28, 18, 30), new Date(2026, 8, 28, 21, 15), 'de', t).duration).toBe(
      '2 Std. 45 Min.'
    );
  });

  it('shows a multi-day event as date range with short weekdays', () => {
    const labels = eventDateTimeLabels(new Date(2026, 11, 12, 10), new Date(2026, 11, 13, 16), 'de', t);
    expect(labels).toEqual({ date: '12.–13. Dez.', weekday: 'Sa – So', time: '10:00 – 16:00', duration: '30 Std.' });
  });

  it('says "Ende offen" without an end time', () => {
    expect(eventDateTimeLabels(new Date(2026, 11, 9, 18, 30), null, 'de', t)).toMatchObject({
      time: '18:30',
      duration: 'Ende offen',
    });
  });
});
