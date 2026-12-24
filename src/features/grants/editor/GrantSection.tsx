import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { Switch } from '@/components/ui/switch';
import { cn } from '@/lib/utils';
import { ChevronDown, Users } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { Via } from './inheritedGrants';
import type { GrantSelection } from './useGrantSelection';

export type GrantEntry = { key: string; description: string };

type Props = {
  title: string;
  entries: GrantEntry[];
  selection: GrantSelection;
  via: Via;
  /** While searching, every section with a hit is open. */
  forceOpen: boolean;
};

/** A collapsible list of grants with a switch for each, and buttons to switch all of them. */
export const GrantSection = ({ title, entries, selection, via, forceOpen }: Props) => {
  const { t } = useTranslation();
  const [open, setOpen] = useState(true);
  const isOpen = open || forceOpen;
  const { saved, selected, set } = selection;
  const activeCount = entries.filter(({ key }) => selected.has(key) || via.has(key)).length;
  const setAll = (on: boolean) =>
    set(
      entries.map((entry) => entry.key),
      on
    );

  return (
    <Collapsible open={isOpen} onOpenChange={setOpen} className="overflow-hidden rounded-xl border bg-card">
      <div className="flex items-center gap-2 bg-muted/40 pr-2">
        <CollapsibleTrigger className="flex flex-1 items-center gap-2 px-3 py-2.5 text-left">
          <ChevronDown className={cn('size-4 shrink-0 transition-transform', !isOpen && '-rotate-90')} />
          <span className="text-sm font-semibold">{title}</span>
          <Badge variant={activeCount ? 'default' : 'secondary'}>
            {activeCount}/{entries.length}
          </Badge>
        </CollapsibleTrigger>
        <Button variant="ghost" size="sm" onClick={() => setAll(true)}>
          {t('grants.all')}
        </Button>
        <Button variant="ghost" size="sm" onClick={() => setAll(false)}>
          {t('grants.none')}
        </Button>
      </div>
      <CollapsibleContent>
        <div className="divide-y">
          {entries.map((entry) => (
            <GrantRow
              key={entry.key}
              entry={entry}
              checked={selected.has(entry.key)}
              changed={selected.has(entry.key) !== saved.has(entry.key)}
              viaGroups={via.get(entry.key)}
              onChange={(on) => set([entry.key], on)}
            />
          ))}
        </div>
      </CollapsibleContent>
    </Collapsible>
  );
};

type GrantRowProps = {
  entry: GrantEntry;
  checked: boolean;
  changed: boolean;
  viaGroups?: string[];
  onChange: (checked: boolean) => void;
};

const GrantRow = ({ entry, checked, changed, viaGroups, onChange }: GrantRowProps) => {
  const { t } = useTranslation();
  const id = `grant-${entry.key}`;
  return (
    <label htmlFor={id} className={cn('flex cursor-pointer items-center gap-3 px-3 py-2.5', changed && 'bg-primary/5')}>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="text-sm font-medium leading-tight">{entry.description || entry.key}</span>
          {viaGroups && (
            <Badge variant="info" className="gap-1">
              <Users className="size-3" />
              {t('grants.viaGroup', { groups: viaGroups.join(', ') })}
            </Badge>
          )}
        </div>
        <code className="text-xs text-muted-foreground">{entry.key}</code>
      </div>
      <Switch id={id} checked={checked} onCheckedChange={onChange} />
    </label>
  );
};
