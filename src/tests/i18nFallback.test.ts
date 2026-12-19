import i18n from 'i18next';
import { describe, expect, test } from 'vitest';

// English loads no German fallback file (see i18n.tsx); translations.test.ts keeps both languages' keys equal.
describe('i18n fallback', () => {
  test('English resolves without German, everything else falls back to German', () => {
    expect(i18n.services.languageUtils.toResolveHierarchy('en')).toEqual(['en']);
    expect(i18n.services.languageUtils.toResolveHierarchy('de')).toEqual(['de']);
    expect(i18n.services.languageUtils.toResolveHierarchy('fr')).toContain('de');
  });
});
