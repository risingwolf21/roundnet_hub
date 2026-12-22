import { CalendarDays, MapPin, Shield } from 'lucide-react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { matchdayDate } from '../playerzone';
import type { BundesligaGroup } from '../repository';

/** When and where a match day is played, and in which group. */
export const MatchdayMeta = ({ group }: { group: BundesligaGroup }) => {
  const { i18n } = useTranslation();
  const dateFormat = new Intl.DateTimeFormat(i18n.resolvedLanguage, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
      {group.play_date && (
        <MetaItem
          icon={<CalendarDays className="size-3.5" />}
          text={dateFormat.format(matchdayDate(group.play_date))}
        />
      )}
      {group.city && <MetaItem icon={<MapPin className="size-3.5" />} text={group.city} />}
      {group.name && <MetaItem icon={<Shield className="size-3.5" />} text={group.name} />}
    </div>
  );
};

const MetaItem = ({ icon, text }: { icon: ReactNode; text: string }) => (
  <span className="flex items-center gap-1">
    {icon}
    {text}
  </span>
);
