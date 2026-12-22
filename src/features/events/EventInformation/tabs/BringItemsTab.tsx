import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { TabsContent } from '@/components/ui/tabs';
import { useGrants } from '@/features/auth/GrantsContext';
import { cn } from '@/lib/utils';
import { useBringOverview, useBringPledges, useUpsetBringPledges } from '@/tanstack/events';
import { Tables } from '@/types/supabase-generated.types';
import { Save } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { Stepper } from '../../dialogs/EventFormParts';

type OverviewItem = Tables<'event_bring_overview'>;
type QuantityByItem = Record<string, number>;

/** What the group needs, who brings how much, and the user's own share, which is saved with one button for all items. */
const BringItemsTab = ({ eventId }: { eventId: string }) => {
  const { t } = useTranslation();
  const { user } = useGrants();
  const { data: overview = [], isLoading: overviewLoading } = useBringOverview(eventId);
  const { data: pledges = [], isLoading: pledgesLoading } = useBringPledges(eventId);
  const savePledges = useUpsetBringPledges();

  // The user's saved quantities, and the ones changed here since.
  const savedQuantities: QuantityByItem = {};
  for (const pledge of pledges) {
    if (pledge.user?.id === user?.id && pledge.item?.id) savedQuantities[pledge.item.id] = pledge.qty ?? 0;
  }
  const [editedQuantities, setEditedQuantities] = useState<QuantityByItem>({});

  const savedQuantity = (itemId: string) => savedQuantities[itemId] ?? 0;
  const myQuantity = (itemId: string) => editedQuantities[itemId] ?? savedQuantity(itemId);
  const unsavedCount = Object.keys(editedQuantities).filter((id) => myQuantity(id) !== savedQuantity(id)).length;

  /** What everyone brings together, with the user's unsaved change already counted. */
  const pledgedQuantity = (item: OverviewItem) => {
    const itemId = item.item_id ?? '';
    return (item.pledged_qty ?? 0) - savedQuantity(itemId) + myQuantity(itemId);
  };
  const neededItems = overview.filter((item) => (item.required_qty ?? 0) > 0);
  const coveredCount = neededItems.filter((item) => pledgedQuantity(item) >= (item.required_qty ?? 0)).length;

  const save = () => {
    const items = overview
      .filter((item) => item.item_id !== null)
      .map((item) => ({ item_id: item.item_id!, quantity: myQuantity(item.item_id!), status: 'pledged' }));

    savePledges.mutate(
      { event: eventId, user: user!.id, items },
      {
        onSuccess: () => {
          setEditedQuantities({});
          toast.success(t('events.bringItems.saveSuccess'));
        },
        onError: () => toast.error(t('events.bringItems.saveError')),
      }
    );
  };

  if (overviewLoading || pledgesLoading) {
    return (
      <BringItemsCard>
        <div className="space-y-3">
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-24 w-full" />
        </div>
      </BringItemsCard>
    );
  }

  if (overview.length === 0) {
    return (
      <BringItemsCard>
        <p className="text-sm text-muted-foreground">{t('events.bringItems.empty')}</p>
      </BringItemsCard>
    );
  }

  return (
    <BringItemsCard
      footer={
        <SaveButton unsavedCount={unsavedCount} disabled={unsavedCount === 0 || savePledges.isPending} onClick={save} />
      }
    >
      <div className="flex items-center justify-between gap-2 pb-2">
        <h3 className="text-sm font-semibold">{t('events.bringItems.title')}</h3>
        {neededItems.length > 0 && (
          <span className="text-xs text-muted-foreground tabular-nums">
            {t('events.bringItems.covered', { count: coveredCount, total: neededItems.length })}
          </span>
        )}
      </div>
      {overview.map((item, index) => {
        const itemId = item.item_id ?? '';
        const othersPledges = pledges.filter(
          (pledge) => pledge.item?.id === itemId && pledge.user?.id !== user?.id && (pledge.qty ?? 0) > 0
        );
        return (
          <BringItemRow
            key={itemId}
            item={item}
            isFirst={index === 0}
            isChanged={myQuantity(itemId) !== savedQuantity(itemId)}
            pledged={pledgedQuantity(item)}
            othersPledges={othersPledges}
            myQuantity={myQuantity(itemId)}
            onChange={(quantity) => setEditedQuantities((previous) => ({ ...previous, [itemId]: quantity }))}
          />
        );
      })}
    </BringItemsCard>
  );
};

const BringItemsCard = ({ children, footer }: { children: React.ReactNode; footer?: React.ReactNode }) => (
  <TabsContent value="bring-items" className="m-0 flex flex-col gap-3">
    <Card>
      <CardContent className="flex flex-col gap-1">{children}</CardContent>
    </Card>
    {footer}
  </TabsContent>
);

/** One item: how much is there and still missing, who brings it, and the stepper for the user's own share. */
const BringItemRow = ({
  item,
  isFirst,
  isChanged,
  pledged,
  othersPledges,
  myQuantity,
  onChange,
}: {
  item: OverviewItem;
  isFirst: boolean;
  isChanged: boolean;
  pledged: number;
  othersPledges: FullEventPledges[];
  myQuantity: number;
  onChange: (quantity: number) => void;
}) => {
  const { t } = useTranslation();
  const required = item.required_qty ?? 0;
  const unit = item.unit ?? '';

  const firstName = (pledge: FullEventPledges) => (pledge.user?.name ?? pledge.user?.displayName ?? '?').split(' ')[0];
  const whoBrings = othersPledges.map((pledge) => `${firstName(pledge)} ${pledge.qty}`);
  if (myQuantity > 0) whoBrings.push(`${t('events.bringItems.me')} ${myQuantity}`);

  return (
    <div className={cn('-mx-2 flex flex-col gap-2.5 rounded-lg p-2', !isFirst && 'mt-1', isChanged && 'bg-primary/5')}>
      <div className="flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold">{item.name}</p>
          <p className="text-xs text-muted-foreground tabular-nums">
            {required > 0
              ? t('events.bringItems.pledged', { pledged, required, unit })
              : t('events.bringItems.pledgedNoNeed', { pledged, unit })}
          </p>
        </div>
        {required > 0 && <MissingQuantity missing={required - pledged} unit={unit} />}
      </div>
      {required > 0 && (
        <PledgedBar
          label={t('events.bringItems.pledged', { pledged, required, unit })}
          pledged={pledged}
          required={required}
        />
      )}
      {whoBrings.length > 0 && <p className="line-clamp-2 text-xs text-muted-foreground">{whoBrings.join(' · ')}</p>}
      <div className="flex items-center justify-between gap-3">
        <span className="text-xs font-medium">{t('events.bringItems.iBring')}</span>
        <Stepper
          label={t('events.bringItems.myPledgeFor', { item: item.name, unit })}
          value={myQuantity}
          onChange={onChange}
        />
      </div>
    </div>
  );
};

const MissingQuantity = ({ missing, unit }: { missing: number; unit: string }) => {
  const { t } = useTranslation();
  if (missing <= 0) return <Badge variant="success">{t('events.bringItems.isCovered')}</Badge>;
  return (
    <span className="shrink-0 text-xs font-semibold tabular-nums">
      {t('events.bringItems.missing', { count: missing, unit })}
    </span>
  );
};

const PledgedBar = ({ label, pledged, required }: { label: string; pledged: number; required: number }) => (
  <div
    role="progressbar"
    aria-label={label}
    aria-valuemin={0}
    aria-valuemax={required}
    aria-valuenow={Math.min(pledged, required)}
    className="h-1.5 overflow-hidden rounded-full bg-muted"
  >
    <div
      className={cn('h-full rounded-full', pledged >= required ? 'bg-success' : 'bg-primary')}
      style={{ width: `${Math.min(pledged / required, 1) * 100}%` }}
    />
  </div>
);

const SaveButton = ({
  unsavedCount,
  disabled,
  onClick,
}: {
  unsavedCount: number;
  disabled: boolean;
  onClick: () => void;
}) => {
  const { t } = useTranslation();
  return (
    <div className="flex flex-col gap-1.5">
      <Button size="lg" className="w-full" onClick={onClick} disabled={disabled}>
        <Save className="size-4" />
        {t('events.bringItems.save')}
      </Button>
      {unsavedCount > 0 && (
        <p className="text-center text-xs text-muted-foreground">
          {t('events.bringItems.unsaved', { count: unsavedCount })}
        </p>
      )}
    </div>
  );
};

export default BringItemsTab;
