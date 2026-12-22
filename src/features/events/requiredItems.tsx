import { useGrants } from '@/features/auth/GrantsContext';
import { useAllItems } from '@/tanstack/items';
import { eventInThePast, EventsUserView } from '@/types/supabaseTypes';
import { Package } from 'lucide-react';
import { useTranslation } from 'react-i18next';

const ATTENDING: (EventAttendance | null)[] = ['Attending', 'AttendingAsTrainer'];

export type RequiredItemStatus = 'coming' | 'declined' | 'open' | 'unassigned';

export type RequiredItemsSummary = {
  /** The needed items the user can see, in the event's order, with their holder's answer. */
  items: { item: FullItemHolder; status: RequiredItemStatus }[];
  /** First needed item whose holder comes, if any. */
  coming?: FullItemHolder;
  /** First needed item the user holds, if any. */
  mine?: FullItemHolder;
  /** Holders of needed items who haven't said yes (for the "missing" box). */
  waitingHolders: string[];
};

/** Who holds the items an event needs and whether they come. Null when the event needs nothing the user can see. */
export const summarizeRequiredItems = (
  // Events cached by an app version from before required_items existed don't have the field.
  requiredIds: number[] | undefined,
  allItems: FullItemHolder[],
  attendance: { user: { id: string } | null; state: EventAttendance | null }[],
  userId: string
): RequiredItemsSummary | null => {
  const needed = (requiredIds ?? [])
    .map((id) => allItems.find((x) => x.id === id))
    .filter((x): x is FullItemHolder => !!x);
  if (needed.length === 0) return null;
  const stateOf = (holderId: string) => attendance.find((a) => a.user?.id === holderId)?.state ?? null;
  const items = needed.map((item) => {
    const holder = item.full_current_holder;
    const state = holder ? stateOf(holder.id) : null;
    const status: RequiredItemStatus = !holder
      ? 'unassigned'
      : ATTENDING.includes(state)
        ? 'coming'
        : state === 'Declined'
          ? 'declined'
          : 'open';
    return { item, status };
  });
  const waitingHolders = [
    ...new Set(items.filter((x) => x.status === 'open').map((x) => x.item.full_current_holder?.name ?? '')),
  ];
  return {
    items,
    coming: items.find((x) => x.status === 'coming')?.item,
    mine: needed.find((x) => x.current_holder === userId),
    waitingHolders,
  };
};

/**
 * List hint "item missing" when nobody holding a needed item has said yes. Only trainers, people who manage
 * attendance and holders of a needed item see it, so players aren't worried by it.
 */
export const RequiredItemMissingHint = ({ event }: { event: EventsUserView }) => {
  const { t } = useTranslation();
  const { user, hasPerm } = useGrants();
  const { data: items = [] } = useAllItems();
  if (event.required_item_holder_attending !== false || event.isCancelled || eventInThePast(event)) return null;
  const holdsOne = items.some((x) => (event.required_items ?? []).includes(x.id) && x.current_holder === user.id);
  if (!holdsOne && !hasPerm('event.signup.trainer') && !hasPerm('event.manage.attendees')) return null;
  return (
    <span className="flex min-w-0 items-center gap-1.5 text-xs font-medium text-warning">
      <Package className="size-3.5 shrink-0" />
      <span className="truncate">{t('events.list.requiredItemMissing')}</span>
    </span>
  );
};
