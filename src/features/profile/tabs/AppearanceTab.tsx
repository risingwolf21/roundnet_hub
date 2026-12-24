import { SegmentedControl } from '@/components/list/ListParts';
import { type Theme, useTheme } from '@/components/ui/theme-provider';
import { useTranslation } from 'react-i18next';

const THEMES: Theme[] = ['system', 'light', 'dark'];

/** Konto → Darstellung: light or dark app, or whatever the device uses. Applied right away, saved on this device. */
export const AppearanceTab = () => {
  const { t } = useTranslation();
  const { theme, setTheme } = useTheme();
  return (
    <section className="flex flex-col gap-3 rounded-xl border bg-card p-4">
      <h2 className="text-sm font-semibold">{t('profile.appearance.mode')}</h2>
      <SegmentedControl
        ariaLabel={t('profile.appearance.mode')}
        value={theme}
        onChange={setTheme}
        options={THEMES.map((value) => ({ value, label: t(`profile.appearance.${value}`) }))}
      />
      <p className="text-xs text-muted-foreground">{t('profile.appearance.hint')}</p>
    </section>
  );
};
