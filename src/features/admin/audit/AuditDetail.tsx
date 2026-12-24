import { Button } from '@/components/ui/button';
import { SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import type { AuditEntry } from '@/repository/AdminUsersRepository';
import { ArrowRight } from 'lucide-react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { contextOf, namesOf, useAuditTexts } from './auditTexts';

export type Person = { id: string; name: string };

/** Everything about one change: who, whom it concerns, and each field before and after. */
export const AuditDetail = ({ entry, onPerson }: { entry: AuditEntry; onPerson: (person: Person) => void }) => {
  const { t, i18n } = useTranslation();
  const { sentenceOf } = useAuditTexts();
  const dateFormat = new Intl.DateTimeFormat(i18n.resolvedLanguage, { dateStyle: 'full', timeStyle: 'short' });
  return (
    <div className="flex flex-col gap-4 px-4 pb-4">
      <SheetHeader className="px-0">
        <div className="flex flex-col">
          <SheetTitle>{sentenceOf(entry)}</SheetTitle>
          <SheetDescription>{dateFormat.format(new Date(entry.at))}</SheetDescription>
        </div>
      </SheetHeader>
      <AboutTable entry={entry} onPerson={onPerson} />
      <div className="flex flex-col gap-1.5">
        <div className="text-sm font-semibold">{t(FIELDS_TITLE[entry.op as keyof typeof FIELDS_TITLE])}</div>
        <div className="divide-y rounded-xl border">
          {shownFields(entry).map((field) => (
            <FieldChange key={field} entry={entry} field={field} />
          ))}
        </div>
        <code className="text-xs text-muted-foreground">
          {entry.table_name} · {entry.op.toLowerCase()} · #{entry.id}
        </code>
      </div>
    </div>
  );
};

const FIELDS_TITLE = {
  INSERT: 'admin.audit.created',
  UPDATE: 'admin.audit.changes',
  DELETE: 'admin.audit.deleted',
} as const;

const AboutTable = ({ entry, onPerson }: { entry: AuditEntry; onPerson: (person: Person) => void }) => {
  const { t } = useTranslation();
  const { actorOf, areaNameOf } = useAuditTexts();
  const context = contextOf(entry);

  /** The name filters the log by that person; the system is nobody to filter by. */
  const personLink = (id: string | null, name: string | null) => {
    if (!id || !name) return <span className="font-medium">{name ?? '–'}</span>;
    return (
      <Button variant="link" className="h-auto min-w-0 p-0" onClick={() => onPerson({ id, name })}>
        <span className="truncate">{name}</span>
      </Button>
    );
  };

  return (
    <div className="divide-y rounded-xl border">
      <AboutRow label={t('admin.audit.changedBy')}>
        {personLink(entry.actor_id === 'system' ? null : entry.actor_id, actorOf(entry))}
      </AboutRow>
      {entry.subject_id && (
        <AboutRow label={t('admin.audit.concernsLabel')}>{personLink(entry.subject_id, entry.subject_name)}</AboutRow>
      )}
      <AboutRow label={t('admin.audit.area')}>
        <span className="font-medium">{areaNameOf(entry)}</span>
      </AboutRow>
      {context && (
        <AboutRow label={t('admin.audit.about')}>
          <span className="min-w-0 truncate font-medium">{context}</span>
        </AboutRow>
      )}
    </div>
  );
};

const AboutRow = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className="flex items-center justify-between gap-3 px-3 py-2.5 text-sm">
    <span className="shrink-0 text-muted-foreground">{label}</span>
    {children}
  </div>
);

const FieldChange = ({ entry, field }: { entry: AuditEntry; field: string }) => {
  const { t } = useTranslation();
  const names = namesOf(entry);
  const before = formatValue(oldDataOf(entry)[field], names);
  const after = formatValue(newDataOf(entry)[field], names);
  const label = t(`admin.audit.fields.${field}`, { defaultValue: '' });
  return (
    <div className="flex min-w-0 flex-col gap-0.5 px-3 py-2">
      {label ? (
        <span className="text-xs text-muted-foreground">{label}</span>
      ) : (
        <code className="text-xs text-muted-foreground">{field}</code>
      )}
      <div className="flex min-w-0 flex-wrap items-center gap-2 text-sm">
        {entry.op === 'UPDATE' ? (
          <>
            <span className="break-all text-muted-foreground line-through">
              {before ?? t('admin.audit.emptyValue')}
            </span>
            <ArrowRight className="size-3.5 shrink-0" />
            <span className="break-all font-medium">{after ?? t('admin.audit.emptyValue')}</span>
          </>
        ) : (
          <span className="break-all">{entry.op === 'DELETE' ? before : after}</span>
        )}
      </div>
    </div>
  );
};

type RowData = Record<string, unknown>;
const oldDataOf = (entry: AuditEntry) => (entry.old_data ?? {}) as RowData;
const newDataOf = (entry: AuditEntry) => (entry.new_data ?? {}) as RowData;

/** The changed fields; for a created or deleted row all fields that have a value. */
const shownFields = (entry: AuditEntry): string[] => {
  if (entry.op === 'UPDATE') return entry.changed_cols;
  const data = entry.op === 'DELETE' ? oldDataOf(entry) : newDataOf(entry);
  return Object.keys(data).filter((field) => formatValue(data[field]) !== null);
};

/** A value as text, with a name instead of an id where one is known; null when it is empty. */
const formatValue = (value: unknown, names: Record<string, string> = {}): string | null => {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value === 'object') return JSON.stringify(value);
  return names[String(value)] ?? String(value);
};
