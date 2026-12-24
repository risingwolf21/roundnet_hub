import { createElement } from 'react';
import {
  Backpack,
  BriefcaseMedical,
  Flashlight,
  KeyRound,
  LucideProps,
  Package,
  Shirt,
  Speaker,
  Tent,
  TrafficCone,
  Trophy,
  Volleyball,
  Wrench,
} from 'lucide-react';

/** Icons an item can show; the name is stored in items.icon. The first one is the default. */
export const ITEM_ICONS = {
  package: Package,
  key: KeyRound,
  ball: Volleyball,
  first_aid: BriefcaseMedical,
  cone: TrafficCone,
  speaker: Speaker,
  shirt: Shirt,
  backpack: Backpack,
  flashlight: Flashlight,
  tent: Tent,
  trophy: Trophy,
  tool: Wrench,
};

export type ItemIconName = keyof typeof ITEM_ICONS;

export const DEFAULT_ITEM_ICON: ItemIconName = 'package';

/** The icon component for a stored name; unknown or empty names get the default. */
export const itemIcon = (icon?: string | null) => ITEM_ICONS[icon as ItemIconName] ?? ITEM_ICONS[DEFAULT_ITEM_ICON];

export const ItemIcon = ({ icon, ...props }: { icon?: string | null } & LucideProps) =>
  createElement(itemIcon(icon), props);
