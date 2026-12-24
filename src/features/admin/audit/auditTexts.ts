import type { AuditEntry } from '@/repository/AdminUsersRepository';
import { CalendarDays, Euro, History, KeyRound, type LucideIcon, Swords, Users } from 'lucide-react';
import { useTranslation } from 'react-i18next';

/** What a log entry says: its area, the person who made the change and what it is about. */

type Area = 'money' | 'keys' | 'members' | 'rights' | 'events' | 'games' | 'other';

export const AREAS: Record<Area, { icon: LucideIcon; tables: string[] }> = {
  money: { icon: Euro, tables: ['history', 'payments', 'vouchers', 'drink', 'tournament_costs'] },
  keys: { icon: KeyRound, tables: ['items', 'item_history'] },
  members: { icon: Users, tables: ['group_user_mapping', 'user', 'event_group', 'trial_invites'] },
  rights: {
    icon: KeyRound,
    tables: ['group_permissions', 'group_features', 'permissions', 'features', 'user_direct_grants'],
  },
  events: {
    icon: CalendarDays,
    tables: [
      'events',
      'event_series',
      'event_attendance_user_mapping',
      'event_comments',
      'event_bring_items',
      'event_bring_pledges',
    ],
  },
  games: { icon: Swords, tables: ['match', 'sets'] },
  other: { icon: History, tables: [] },
};

export const areaOf = (entry: AuditEntry): Area =>
  (Object.keys(AREAS) as Area[]).find((area) => AREAS[area].tables.includes(entry.table_name)) ?? 'other';

/** Names of the people, groups, events ... whose ids are in the entry, by id. */
export const namesOf = (entry: AuditEntry) => (entry.names ?? {}) as Record<string, string>;

/** The columns that can name what a change is about, the most telling ones first. */
const CONTEXT_COLUMNS = ['group', 'event', 'event_id', 'drink', 'key', 'challenge', 'series_id'];

/** What the change is about besides the person: the row's own title or name, else its group, event, drink or item. */
export const contextOf = (entry: AuditEntry): string | null => {
  const data = (entry.new_data ?? entry.old_data ?? {}) as Record<string, unknown>;
  const ownName = entry.table_name === 'user' ? null : (data.title ?? data.name);
  if (typeof ownName === 'string' && ownName) return ownName;
  const names = namesOf(entry);
  for (const column of CONTEXT_COLUMNS) {
    const name = data[column] != null ? names[String(data[column])] : undefined;
    if (name) return name;
  }
  return null;
};

/** Texts for an entry in the user's language. */
export const useAuditTexts = () => {
  const { t } = useTranslation();
  const actorOf = (entry: AuditEntry) =>
    entry.actor_id === 'system' ? t('admin.audit.system') : (entry.actor_name ?? t('admin.audit.unknown'));
  /** The kind of thing that was changed, e.g. "a drink". */
  const thingOf = (entry: AuditEntry) =>
    t(`admin.audit.tables.${entry.table_name}`, { defaultValue: t('admin.audit.tables.fallback') });
  const areaNameOf = (entry: AuditEntry) => t(`admin.audit.areas.${areaOf(entry)}`);
  /** "Karl changed an event". */
  const sentenceOf = (entry: AuditEntry) =>
    t(`admin.audit.op.${entry.op}`, { actor: actorOf(entry), what: thingOf(entry) });

  const matches = (entry: AuditEntry, term: string) =>
    [actorOf(entry), entry.subject_name ?? '', contextOf(entry) ?? '', thingOf(entry), areaNameOf(entry)].some((text) =>
      text.toLowerCase().includes(term)
    );
  return { actorOf, areaNameOf, sentenceOf, matches };
};
