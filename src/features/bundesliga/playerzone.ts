/** The player id the playerzone rosters use: the number of the RG ID ("SAR221" → "221"). */
export const playerzoneId = (rgId: string | null | undefined): string | null => rgId?.match(/\d+/)?.[0] ?? null;

/** When a lineup was published, e.g. "Sa., 28. Nov., 18:04". */
export const formatPublishedAt = (iso: string, language: string | undefined): string =>
  new Intl.DateTimeFormat(language, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(iso));

/** A match day's date (yyyy-mm-dd) as a Date at noon, so no time zone moves it to another day. */
export const matchdayDate = (playDate: string): Date => new Date(`${playDate}T12:00:00`);
