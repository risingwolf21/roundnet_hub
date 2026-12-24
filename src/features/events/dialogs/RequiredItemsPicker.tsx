import { SwipeSheet } from '@/components/SwipeSheet';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { DialogProps } from '@/contexts/DialogsProvider';
import { visibleColor } from '@/features/groups/groupColor';
import { cn } from '@/lib/utils';
import { useAllItems } from '@/tanstack/items';
import { ChevronRight } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

/** Sheet to tick the items an event needs. "Fertig" and swiping down both keep the choice. */
export const RequiredItemsPickerSheet = ({
  open,
  onClose,
  payload: { selected },
}: DialogProps<{ selected: number[] }, number[]>) => {
  const { t } = useTranslation();
  const { data: items = [] } = useAllItems();
  const [chosen, setChosen] = useState(selected);
  const close = () => onClose(chosen);

  return (
    <SwipeSheet
      open={open}
      onClose={close}
      title={t('events.creation.requiredItems')}
      description={t('events.creation.requiredItemsChosen', { count: chosen.length })}
    >
      {items.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t('events.creation.requiredItemsEmpty')}</p>
      ) : (
        <div className="flex flex-col gap-2">
          {items.map((item) => {
            const checked = chosen.includes(item.id);
            return (
              <label
                key={item.id}
                className={cn(
                  'flex cursor-pointer items-center gap-3 rounded-lg border px-3 py-2',
                  checked && 'border-primary bg-primary/5'
                )}
              >
                <Checkbox
                  checked={checked}
                  onCheckedChange={(on) =>
                    setChosen((ids) => (on ? [...ids, item.id] : ids.filter((id) => id !== item.id)))
                  }
                />
                <span
                  className="size-2.5 shrink-0 rounded-sm"
                  style={{ backgroundColor: visibleColor(item.color) }}
                  aria-hidden="true"
                />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm">{item.name}</span>
                  <span className="block truncate text-xs text-muted-foreground">
                    {item.full_current_holder?.name ?? t('keys.screen.noHolder')}
                  </span>
                </span>
              </label>
            );
          })}
        </div>
      )}
      <Button className="w-full" onClick={close}>
        {t('events.creation.requiredItemsDone')}
      </Button>
    </SwipeSheet>
  );
};

/** Form row showing the chosen items as chips; tapping it opens the picker sheet. */
export const RequiredItemsField = ({ value, onOpen }: { value: number[]; onOpen: () => void }) => {
  const { t } = useTranslation();
  const { data: items = [] } = useAllItems();
  const chosen = value.map((id) => items.find((item) => item.id === id)).filter((item) => !!item);
  return (
    <div className="flex flex-col gap-2">
      <div>
        <p className="text-sm font-medium">{t('events.creation.requiredItems')}</p>
        <p className="text-xs text-muted-foreground">{t('events.creation.requiredItemsHint')}</p>
      </div>
      <button
        type="button"
        onClick={onOpen}
        aria-label={t('events.creation.requiredItemsChange')}
        className="flex min-h-11 items-center gap-2 rounded-lg border bg-background px-3 py-2 text-left outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
      >
        <span className="flex min-w-0 flex-1 flex-wrap gap-1.5">
          {chosen.length === 0 ? (
            <span className="text-sm text-muted-foreground">{t('events.creation.requiredItemsNone')}</span>
          ) : (
            chosen.map((item) => (
              <span
                key={item.id}
                className="inline-flex max-w-full items-center gap-1.5 rounded-full bg-primary/10 px-2 py-0.5 text-xs text-primary"
              >
                <span
                  className="size-2 shrink-0 rounded-sm"
                  style={{ backgroundColor: visibleColor(item.color) }}
                  aria-hidden="true"
                />
                <span className="truncate">{item.name}</span>
              </span>
            ))
          )}
        </span>
        <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
      </button>
    </div>
  );
};
