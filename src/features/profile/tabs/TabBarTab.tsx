import { SwipeSheet } from '@/components/SwipeSheet';
import { pickTab, TabKey, TabSlot } from '@/components/layout/tabBarChoice';
import { useTabBar } from '@/components/layout/useTabBar';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { useUpdateTabBar } from '@/tanstack/user';
import { UserWithGroups } from '@/types/supabaseTypes';
import { Check, ChevronRight, Home, Menu, PanelBottom, Plus, RotateCcw } from 'lucide-react';
import { ReactNode, useState } from 'react';
import { useTranslation } from 'react-i18next';

// The three middle slots of the bar, by position.
const SLOTS = [0, 1, 2] as const;

/** Konto → Tab-Leiste: pick the three middle tabs of the phone tab bar. Every pick is saved right away. */
export function TabBarTab({ user }: { user: UserWithGroups }) {
  const { t } = useTranslation();
  const { slots, pages, saved } = useTabBar();
  const update = useUpdateTabBar(user);
  const [picking, setPicking] = useState<number | null>(null);

  const choose = (key: TabKey) => {
    if (picking === null) return;
    const from = slots.indexOf(key);
    const next = pickTab(slots, picking, key).map((slot, index) =>
      // Slots the pick doesn't touch keep what was saved, so a page that is only hidden for now (feature
      // switched off) comes back later. An empty slot is saved as '' and takes the next default then.
      index === picking || index === from ? (slot ?? '') : (saved?.[index] ?? slot ?? '')
    );
    setPicking(null);
    update.mutate(next);
  };

  return (
    <>
      <section className="flex flex-col gap-3 rounded-xl border bg-card p-4">
        <h2 className="flex items-center gap-2 text-sm font-semibold">
          <span className="flex size-7 items-center justify-center rounded-md bg-primary/10 text-primary [&_svg]:size-4">
            <PanelBottom />
          </span>
          {t('profile.tabBar.preview')}
        </h2>
        <div className="flex overflow-hidden rounded-xl border bg-background">
          <PreviewTab label={t('navigation.tabs.home')} icon={<Home />} />
          {SLOTS.map((index) => {
            const key = slots[index];
            const page = key ? pages.get(key) : undefined;
            return (
              <PreviewTab
                key={index}
                number={index + 1}
                label={page?.label ?? t('profile.tabBar.empty')}
                icon={page?.icon ?? <Plus />}
                selected={picking === index}
                onClick={() => setPicking(index)}
              />
            );
          })}
          <PreviewTab label={t('navigation.tabs.more')} icon={<Menu />} />
        </div>
        <p className="text-xs text-muted-foreground">{t('profile.tabBar.previewHint')}</p>
      </section>

      <nav className="flex flex-col divide-y overflow-hidden rounded-xl border bg-card">
        {SLOTS.map((index) => {
          const key = slots[index];
          const page = key ? pages.get(key) : undefined;
          return (
            <button
              key={index}
              type="button"
              onClick={() => setPicking(index)}
              className="flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-muted/50 active:bg-muted"
            >
              <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary [&_svg]:size-4">
                {page?.icon ?? <Plus />}
              </span>
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="text-xs text-muted-foreground">{t('profile.tabBar.slot', { number: index + 1 })}</span>
                <span className="truncate text-sm font-medium">{page?.title ?? t('profile.tabBar.empty')}</span>
              </span>
              <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
            </button>
          );
        })}
      </nav>

      <div className="flex flex-col gap-2">
        <Button
          variant="outline"
          className="max-sm:w-full sm:self-start"
          disabled={!saved}
          onClick={() => update.mutate(null)}
        >
          <RotateCcw />
          {t('profile.tabBar.reset')}
        </Button>
        <p className="text-xs text-muted-foreground max-sm:text-center">{t('profile.tabBar.synced')}</p>
      </div>

      <SwipeSheet
        open={picking !== null}
        onClose={() => setPicking(null)}
        title={t('profile.tabBar.pick', { number: (picking ?? 0) + 1 })}
        description={t('profile.tabBar.pickHint')}
      >
        <div className="grid grid-cols-4 gap-x-1 gap-y-4 pt-1">
          {[...pages.values()].map((page) => (
            <PageTile key={page.key} page={page} slots={slots} picking={picking} onClick={() => choose(page.key)} />
          ))}
        </div>
      </SwipeSheet>
    </>
  );
}

const PreviewTab = ({
  label,
  icon,
  number,
  selected,
  onClick,
}: {
  label: string;
  icon: ReactNode;
  number?: number;
  selected?: boolean;
  onClick?: () => void;
}) => {
  const content = (
    <>
      <span
        className={cn(
          'relative flex h-8 w-full max-w-14 items-center justify-center rounded-full [&_svg]:size-5',
          onClick && 'border-[1.5px] border-dashed border-primary/50 bg-primary/5 text-primary',
          selected && 'border-solid border-primary bg-primary text-primary-foreground'
        )}
      >
        {icon}
        {number && (
          <span className="absolute -top-1.5 -right-1.5 flex size-4 items-center justify-center rounded-full border bg-background text-[10px] font-bold text-foreground">
            {number}
          </span>
        )}
      </span>
      <span className="max-w-full truncate px-0.5">{label}</span>
    </>
  );
  const className = cn(
    'flex h-16 min-w-0 flex-1 flex-col items-center justify-center gap-1 px-0.5 text-[11px] font-medium',
    onClick ? 'text-foreground' : 'text-muted-foreground/70'
  );
  return onClick ? (
    <button type="button" onClick={onClick} aria-label={label} className={className}>
      {content}
    </button>
  ) : (
    <div aria-hidden className={className}>
      {content}
    </div>
  );
};

const PageTile = ({
  page,
  slots,
  picking,
  onClick,
}: {
  page: { key: TabKey; label: string; icon: ReactNode };
  slots: TabSlot[];
  picking: number | null;
  onClick: () => void;
}) => {
  const { t } = useTranslation();
  const at = slots.indexOf(page.key);
  const current = at !== -1 && at === picking;
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={current}
      aria-description={at !== -1 && !current ? t('profile.tabBar.onSlot', { number: at + 1 }) : undefined}
      className={cn(
        'flex min-w-0 flex-col items-center gap-1.5 text-center text-xs font-medium',
        current && 'font-semibold text-primary'
      )}
    >
      <span
        className={cn(
          'relative flex size-13 items-center justify-center rounded-2xl [&_svg]:size-[22px]',
          current ? 'bg-primary text-primary-foreground' : 'bg-primary/10 text-primary'
        )}
      >
        {page.icon}
        {current && (
          <span className="absolute -top-1.5 -right-1.5 flex size-5 items-center justify-center rounded-full bg-primary text-primary-foreground ring-2 ring-background [&_svg]:size-3">
            <Check />
          </span>
        )}
        {at !== -1 && !current && (
          <span className="absolute -top-1.5 -right-2 rounded-full bg-foreground px-1.5 text-[10px] font-bold text-background ring-2 ring-background">
            {at + 1}
          </span>
        )}
      </span>
      <span className="w-full truncate">{page.label}</span>
    </button>
  );
};
