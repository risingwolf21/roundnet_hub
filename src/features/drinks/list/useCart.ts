import { DrinkCounter } from '@/types/supabaseTypes';
import { useState } from 'react';

/** The drinks chosen but not booked yet, by drink id. */
export const useCart = () => {
  const [items, setItems] = useState<Record<string, DrinkCounter>>({});

  const add = (drink: Drink) =>
    setItems((previous) => {
      const item = previous[drink.id];
      return { ...previous, [drink.id]: item ? { ...item, count: item.count + 1 } : { ...drink, count: 1 } };
    });

  const remove = (drink: Drink) =>
    setItems((previous) => {
      const { [drink.id]: item, ...rest } = previous;
      if (!item) return previous;
      return item.count > 1 ? { ...previous, [drink.id]: { ...item, count: item.count - 1 } } : rest;
    });

  const list = Object.values(items);
  return {
    list,
    add,
    remove,
    clear: () => setItems({}),
    countOf: (drink: Drink) => items[drink.id]?.count ?? 0,
    totalCount: list.reduce((sum, item) => sum + item.count, 0),
    totalPrice: list.reduce((sum, item) => sum + item.count * (item.price ?? 0), 0),
  };
};
