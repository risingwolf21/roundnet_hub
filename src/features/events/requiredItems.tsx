import { useGrants } from '@/features/auth/GrantsContext';
import { useAllItems } from '@/tanstack/items';
import { eventInThePast, EventsUserView } from '@/types/supabaseTypes';
import { KeyRound } from 'lucide-react';
import { useTranslation } from 'react-i18next';

const ATTENDING: (EventAttendance | null)[] = ['Attending', 'AttendingAsTrainer'];

export type RequiredItemsSummary = {
  /** Names of the needed items the user can see, in the event's order. */
  names: string[];
  state: 'yours' | 'coming' | 'missing';
  /** Item and holder for "coming" / "yours". */
  item?: string;
  holder?: string;
};

/** What the event page says about the items an event needs: you have one, a holder comes, or nobody with one comes. */
export const summarizeRequiredItems = (
  requiredIds: number[],
  items: FullItemHolder[],
  attendance: { user: { id: string } | null; state: EventAttendance | null }[],
  userId: string
): RequiredItemsSummary | null => {
  const needed = requiredIds.map((id) => items.find((x) => x.id === id)).filter((x): x is FullItemHolder => !!x);
  if (needed.length === 0) return null;
  const names = needed.map((x) => x.name);
  const mine = needed.find((x) => x.current_holder === userId);
  if (mine) return { names, state: 'yours', item: mine.name };
  const attendingIds = new Set(attendance.filter((a) => ATTENDING.includes(a.state)).map((a) => a.user?.id));
  const coming = needed.find((x) => x.full_current_holder && attendingIds.has(x.full_current_holder.id));
  if (coming) return { names, state: 'coming', item: coming.name, holder: coming.full_current_holder?.name ?? '' };
  return { names, state: 'missing' };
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
  const holdsOne = items.some((x) => event.required_items.includes(x.id) && x.current_holder === user.id);
  if (!holdsOne && !hasPerm('event.signup.trainer') && !hasPerm('event.manage.attendees')) return null;
  return (
    <span className="flex min-w-0 items-center gap-1.5 text-xs font-medium text-warning">
      <KeyRound className="size-3.5 shrink-0" />
      <span className="truncate">{t('events.list.requiredItemMissing')}</span>
    </span>
  );
};
