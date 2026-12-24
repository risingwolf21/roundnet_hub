import {
  Bell,
  CalendarDays,
  type LucideIcon,
  Megaphone,
  MessageSquare,
  Package,
  ShoppingBag,
  Swords,
  Target,
  Users,
  Wine,
} from 'lucide-react';

// By the start of the topic, the more specific one first.
const ICONS: [string, LucideIcon][] = [
  ['event.comment', MessageSquare],
  ['announcement.comment', MessageSquare],
  ['event', CalendarDays],
  ['announcement', Megaphone],
  ['challenge', Target],
  ['game', Swords],
  ['group', Users],
  ['item', Package],
  ['drink', Wine],
  ['shop', ShoppingBag],
];

/** What a notification is about, as an icon. */
export const TopicIcon = ({ topic, className }: { topic: string | null; className?: string }) => {
  const Icon = ICONS.find(([start]) => topic?.startsWith(start))?.[1] ?? Bell;
  return <Icon className={className} />;
};
