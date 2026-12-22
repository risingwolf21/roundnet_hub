import { useDialogs } from '@/contexts/DialogsProvider';
import { Has } from '@/hooks/useGrants';
import { Package } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { FormSection, ToggleRow } from '../EventFormParts';
import { RequiredItemsField, RequiredItemsPickerSheet } from '../RequiredItemsPicker';
import { EventSectionProps } from './eventDraft';

/** Club items the event needs and the constellations switch, each only for groups with that feature. */
export const ExtrasSection = ({ event, changeEvent }: EventSectionProps) => {
  const { t } = useTranslation();
  const dialogs = useDialogs();
  const requiredItems = event.required_items ?? [];

  const pickRequiredItems = async () => {
    const itemIds = await dialogs.open(RequiredItemsPickerSheet, { selected: requiredItems });
    if (itemIds) changeEvent({ required_items: itemIds });
  };

  return (
    <Has feat={['items', 'games']} any>
      <FormSection icon={Package} title={t('events.creation.sectionExtras')}>
        <Has feat="items">
          <RequiredItemsField value={requiredItems} onOpen={pickRequiredItems} />
        </Has>

        <Has feat="games">
          <ToggleRow
            id="event-constellations_enabled"
            title={t('events.creation.constellationsEnabled')}
            description={t('events.creation.constellationsEnabledHint')}
            checked={!!event.constellations_enabled}
            onCheckedChange={(checked) => changeEvent({ constellations_enabled: checked })}
          />
        </Has>
      </FormSection>
    </Has>
  );
};
