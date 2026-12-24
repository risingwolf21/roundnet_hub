import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useDialogs } from '@/contexts/DialogsProvider';
import { useGrants } from '@/features/auth/GrantsContext';
import { Pencil, ShoppingBag } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { FormSection } from '../EventFormParts';
import { PledgesDialog } from './PledgesDialog';

type BringItemsSectionProps = {
  eventId: string;
  bringItems: BringItems[];
  onChange: (bringItems: BringItems[]) => void;
};

/** Things the attendees can offer to bring, e.g. "3x Kuchen". */
export const BringItemsSection = ({ eventId, bringItems, onChange }: BringItemsSectionProps) => {
  const { t } = useTranslation();
  const dialogs = useDialogs();
  const { user } = useGrants();

  const editItems = async () => {
    const editedItems = await dialogs.open(PledgesDialog, { bringItems, eventId, user });
    onChange(editedItems ?? []);
  };

  return (
    <FormSection icon={ShoppingBag} title={t('events.creation.bringItems')}>
      <div className="flex items-center gap-3">
        <div className="flex min-w-0 flex-1 flex-wrap gap-1.5">
          {bringItems.map((item, index) => (
            <Badge key={item.id || index}>{`${item.required_qty}x ${item.name}`}</Badge>
          ))}
          {bringItems.length === 0 && (
            <span className="text-sm text-muted-foreground">{t('events.creation.noBringItems')}</span>
          )}
        </div>
        <Button type="button" variant="outline" onClick={editItems}>
          <Pencil />
          {t('events.creation.change')}
        </Button>
      </div>
    </FormSection>
  );
};
