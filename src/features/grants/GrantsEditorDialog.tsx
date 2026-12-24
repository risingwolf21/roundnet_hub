import { useFeatures, useGrantCatalog, usePermissions, useUserEffectiveGrants } from '@/tanstack/grants';
import { UseQueryResult } from '@tanstack/react-query';
import { Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogBody,
  DialogClose,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { DialogProps } from '@/contexts/DialogsProvider';
import { type GrantEntry, GrantSection } from './editor/GrantSection';
import { GrantsSummary } from './editor/GrantsSummary';
import { inheritedGrants, type Via } from './editor/inheritedGrants';
import { type GrantSelection, useGrantSelection } from './editor/useGrantSelection';
import { GRANT_CATEGORY_ORDER, grantCategory } from './grantCategories';

export type GroupResult = {
  grantPerm: string[];
  revokePerm: string[];
  grantFeat: string[];
  revokeFeat: string[];
};

export type GrantsEditorProps = {
  title: string;
  id: string;
  /** Users additionally inherit grants from their groups; those are shown read-only. */
  kind: 'group' | 'user';
  currentPermissions: (id: string) => UseQueryResult<string[], Error>;
  currentFeatures: (id: string) => UseQueryResult<string[], Error>;
};

const NONE: string[] = [];

/** The editor: inside the dialog on phones and tablets, in the panel next to the list on wide screens. */
export const GrantsEditor = ({
  payload,
  onSave,
  onCancel,
}: {
  payload: GrantsEditorProps;
  onSave: (result: GroupResult) => void;
  onCancel: () => void;
}) => {
  const { t } = useTranslation();
  const { data: catalog } = useGrantCatalog();
  // Warm the plain name lists that the mutations' optimistic updates rely on.
  usePermissions();
  useFeatures();

  const { data: savedPermissions = NONE, isSuccess: hasPermissions } = payload.currentPermissions(payload.id);
  const { data: savedFeatures = NONE, isSuccess: hasFeatures } = payload.currentFeatures(payload.id);
  const { data: effective } = useUserEffectiveGrants(payload.kind === 'user' ? payload.id : undefined);
  const inherited = useMemo(() => inheritedGrants(effective ?? []), [effective]);
  // The wide layout passes key={payload.id}, so another user or group starts with no changes.
  const permissions = useGrantSelection(savedPermissions);
  const features = useGrantSelection(savedFeatures);

  const [search, setSearch] = useState('');
  const [onlyActive, setOnlyActive] = useState(false);
  const query = search.trim().toLowerCase();

  const visible = (grants: { name: string; description: string | null }[], { selected }: GrantSelection, via: Via) =>
    grants
      .map(({ name, description }): GrantEntry => ({ key: name, description: description ?? '' }))
      .filter(({ key, description }) => key.toLowerCase().includes(query) || description.toLowerCase().includes(query))
      .filter(({ key }) => !onlyActive || selected.has(key) || via.has(key));

  const visibleFeatures = visible(catalog?.features ?? [], features, inherited.features);
  const visiblePermissions = visible(catalog?.permissions ?? [], permissions, inherited.permissions);
  const loading = !hasPermissions || !hasFeatures || !catalog;

  const added = permissions.added.length + features.added.length;
  const removed = permissions.removed.length + features.removed.length;
  const hasChanges = added + removed > 0;
  const save = () =>
    onSave({
      grantPerm: permissions.added,
      revokePerm: permissions.removed,
      grantFeat: features.added,
      revokeFeat: features.removed,
    });

  return (
    <>
      <DialogBody>
        <div className="flex flex-col gap-4 p-2 pb-4">
          <GrantsSummary
            kind={payload.kind}
            permissionCount={countActive(permissions, inherited.permissions)}
            featureCount={countActive(features, inherited.features)}
            groups={inherited.groups}
          />

          <div className="sticky top-0 z-10 -mx-2 flex items-center gap-2 bg-background/95 px-2 py-2 backdrop-blur">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                className="pl-9"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder={t('grants.search')}
              />
            </div>
            <Button variant={onlyActive ? 'default' : 'outline'} onClick={() => setOnlyActive((isOn) => !isOn)}>
              {t('grants.onlyActive')}
            </Button>
          </div>

          {!loading && visibleFeatures.length > 0 && (
            <GrantSection
              title={t('grants.features')}
              entries={visibleFeatures}
              selection={features}
              via={inherited.features}
              forceOpen={!!query}
            />
          )}
          {!loading &&
            GRANT_CATEGORY_ORDER.map((category) => {
              const entries = visiblePermissions.filter((entry) => grantCategory(entry.key) === category);
              if (entries.length === 0) return null;
              return (
                <GrantSection
                  key={category}
                  title={t(`grants.categories.${category}`)}
                  entries={entries}
                  selection={permissions}
                  via={inherited.permissions}
                  forceOpen={!!query}
                />
              );
            })}
          {!loading && visibleFeatures.length + visiblePermissions.length === 0 && (
            <p className="py-8 text-center text-sm text-muted-foreground">{t('grants.noResults')}</p>
          )}
        </div>
      </DialogBody>
      <DialogFooter variant={'fullscreen'}>
        <div className="flex w-full items-center gap-3">
          <Button variant="outline" onClick={onCancel}>
            {t('common.cancel')}
          </Button>
          <Button className="flex-1" disabled={!hasChanges} onClick={save}>
            {hasChanges ? t('grants.saveChanges', { added, removed }) : t('common.save')}
          </Button>
        </div>
      </DialogFooter>
    </>
  );
};

/** Own grants and those from groups, each counted once. */
const countActive = ({ selected }: GrantSelection, via: Via) => new Set([...selected, ...via.keys()]).size;

export const GrantsEditorDialog = ({ payload, open, onClose }: DialogProps<GrantsEditorProps, GroupResult | null>) => (
  <Dialog open={open} onOpenChange={(isOpen) => !isOpen && onClose(null)}>
    <DialogContent variant={'fullscreen'}>
      <DialogHeader variant={'appbar'}>
        <DialogTitle className="flex-1 truncate">{payload.title}</DialogTitle>
        <DialogClose />
      </DialogHeader>
      <GrantsEditor payload={payload} onSave={onClose} onCancel={() => onClose(null)} />
    </DialogContent>
  </Dialog>
);
