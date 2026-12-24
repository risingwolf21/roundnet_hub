import { sideBar } from '@/components/list/ListParts';
import { Item, ItemContent, ItemDescription, ItemTitle } from '@/components/ui/item';
import { cn } from '@/lib/utils';
import type { AuditEntry } from '@/repository/AdminUsersRepository';
import { format } from 'date-fns';
import { useTranslation } from 'react-i18next';
import { AREAS, areaOf, contextOf, useAuditTexts } from './auditTexts';

const TONES = { INSERT: 'success', UPDATE: 'neutral', DELETE: 'error' } as const;

/** One change in the list: who did what, and when. */
export const AuditEntryRow = ({ entry, onClick }: { entry: AuditEntry; onClick: () => void }) => {
  const { t } = useTranslation();
  const { sentenceOf, areaNameOf } = useAuditTexts();
  const Icon = AREAS[areaOf(entry)].icon;
  const details = [
    format(new Date(entry.at), 'HH:mm'),
    contextOf(entry) ?? areaNameOf(entry),
    entry.subject_name && t('admin.audit.concerns', { name: entry.subject_name }),
  ];
  return (
    <Item
      variant="outline"
      render={<button type="button" />}
      onClick={onClick}
      className={cn('cursor-pointer py-2 text-left', sideBar(TONES[entry.op as keyof typeof TONES] ?? 'neutral'))}
    >
      <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
        <Icon className="size-4" />
      </div>
      <ItemContent>
        <ItemTitle className="line-clamp-2">{sentenceOf(entry)}</ItemTitle>
        <ItemDescription className="truncate">{details.filter(Boolean).join(' · ')}</ItemDescription>
      </ItemContent>
    </Item>
  );
};
