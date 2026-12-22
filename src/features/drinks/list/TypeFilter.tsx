import { cn } from '@/lib/utils';
import { nameOfProductType } from '@/utils';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

const STORAGE_KEY = 'visibleTypes';

/** The kinds of products in the list; the choice is kept on this device. */
export const useVisibleTypes = () => {
  const [visibleTypes, setVisibleTypes] = useState<ProductType[]>(
    (localStorage.getItem(STORAGE_KEY)?.split(';') as ProductType[]) ?? ['Drink']
  );

  const toggleType = (type: ProductType) => {
    const next = visibleTypes.includes(type)
      ? visibleTypes.filter((visible) => visible !== type)
      : [...visibleTypes, type];
    setVisibleTypes(next);
    localStorage.setItem(STORAGE_KEY, next.join(';'));
  };

  return { visibleTypes, toggleType };
};

/** One button per kind of product, to show or hide it. */
export const TypeFilter = ({
  types,
  visible,
  onToggle,
}: {
  types: ProductType[];
  visible: ProductType[];
  onToggle: (type: ProductType) => void;
}) => {
  const { t } = useTranslation();
  return (
    <div className="flex flex-wrap gap-2 px-1" role="group" aria-label={t('common.filter')}>
      {types.map((type) => {
        const active = visible.includes(type);
        return (
          <button
            key={type}
            type="button"
            aria-pressed={active}
            onClick={() => onToggle(type)}
            className={cn(
              'h-9 rounded-full border px-4 text-sm font-medium transition-colors',
              active ? 'border-primary bg-primary text-primary-foreground' : 'bg-card text-muted-foreground'
            )}
          >
            {nameOfProductType(type)}
          </button>
        );
      })}
    </div>
  );
};
