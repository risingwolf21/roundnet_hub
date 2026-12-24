import { ListError, ListSectionHeader, ListSkeleton, type SideBarTone } from '@/components/list/ListParts';
import { PullToRefresh } from '@/components/PullToRefresh';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { AppBar } from '@/components/ui/appbar';
import { Button } from '@/components/ui/button';
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty';
import { useDialogs } from '@/contexts/DialogsProvider';
import { Has } from '@/hooks/useGrants';
import { useAppConfig } from '@/tanstack/appConfig';
import { useAllItems } from '@/tanstack/items';
import { Info, Package, Plus, TriangleAlert, UserCheck, Users } from 'lucide-react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useGrants } from '../auth/GrantsContext';
import { EditOrAddItemDialog } from './dialogs/EditOrAddItemDialog';
import { ItemRow } from './ItemRow';
import { useHandOver } from './useHandOver';
import { useHandOverLink } from './useHandOverLink';

const EMPTY_KEY: ItemUpdate = { name: '', color: '#16a34a', created_at: '', current_holder: null };

/**
 * Who has which item: mine, those without a holder, everybody else's.
 *
 * The list is in ItemRow, passing an item on in useHandOver, and links that start a hand-over in useHandOverLink.
 */
const ItemHolderScreen = () => {
  const { t } = useTranslation();
  const dialogs = useDialogs();
  const { user, hasPerm } = useGrants();
  const { data: items = [], isLoading, error, refetch } = useAllItems();
  // Info text above the list, set per tenant in app_config; absent or empty hides it.
  const infoText = useAppConfig().data?.items_info_text;
  const { handOver, pendingItemId } = useHandOver();
  useHandOverLink(items, handOver);

  const canHandOver = hasPerm('items.update.holder');
  const mine = items.filter((item) => item.full_current_holder?.id === user.id);
  const unassigned = items.filter((item) => !item.full_current_holder);
  const others = items.filter((item) => item.full_current_holder && item.full_current_holder.id !== user.id);

  const section = (title: string, icon: ReactNode, tone: SideBarTone, sectionItems: FullItemHolder[]) =>
    sectionItems.length > 0 && (
      <section className="flex flex-col gap-2">
        <ListSectionHeader icon={icon} title={title} count={sectionItems.length} />
        {sectionItems.map((item) => (
          <ItemRow
            key={item.id_uuid}
            item={item}
            tone={tone}
            isHandingOver={pendingItemId === item.id}
            onHandOver={canHandOver ? handOver : undefined}
          />
        ))}
      </section>
    );

  const list = () => {
    if (isLoading) return <ListSkeleton rows={4} />;
    if (error) {
      return (
        <ListError
          title={t('keys.screen.loadError')}
          description={t('keys.screen.loadErrorDescription')}
          retryLabel={t('keys.screen.retry')}
          onRetry={() => refetch()}
        />
      );
    }
    if (items.length === 0) return <NoItems />;
    return (
      <>
        {!canHandOver && <p className="px-2 text-xs text-muted-foreground">{t('keys.screen.noHandoverPermission')}</p>}
        {section(t('keys.screen.mine'), <UserCheck />, 'primary', mine)}
        {section(t('keys.screen.unassigned'), <TriangleAlert />, 'warning', unassigned)}
        {section(t('keys.screen.others'), <Users />, 'neutral', others)}
      </>
    );
  };

  return (
    <div>
      <AppBar
        className="!border-b !shadow-sm"
        title={t('browse.keys')}
        user={user}
        actions={
          <Has perm={'items.manage'}>
            <Button
              size={'icon-lg'}
              variant={'ghost'}
              aria-label={t('keys.dialog.create')}
              onClick={() => dialogs.open(EditOrAddItemDialog, { itemToEdit: EMPTY_KEY })}
            >
              <Plus />
            </Button>
          </Has>
        }
      />
      <main className="flex-1 size-full pb-safe-bottom">
        <PullToRefresh
          onRefresh={async () => {
            await refetch();
          }}
        >
          <div
            className="mx-auto flex w-full max-w-5xl flex-col gap-2 p-2"
            style={{ paddingBottom: 'calc(2rem + env(safe-area-inset-bottom))' }}
          >
            {infoText && (
              <Alert variant="info">
                <Info />
                <AlertDescription className="whitespace-pre-line text-xs">{infoText}</AlertDescription>
              </Alert>
            )}
            {list()}
          </div>
        </PullToRefresh>
      </main>
    </div>
  );
};

const NoItems = () => {
  const { t } = useTranslation();
  return (
    <Empty className="mt-12">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <Package />
        </EmptyMedia>
        <EmptyTitle>{t('keys.screen.empty')}</EmptyTitle>
        <EmptyDescription>{t('keys.screen.emptyDescription')}</EmptyDescription>
        <Has perm="items.manage">
          <EmptyDescription>{t('keys.screen.emptyAdminHint')}</EmptyDescription>
        </Has>
      </EmptyHeader>
    </Empty>
  );
};

export default ItemHolderScreen;
