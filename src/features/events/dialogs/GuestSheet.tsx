import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { UserPlus } from 'lucide-react';

import { SegmentedControl } from '@/components/list/ListParts';
import { SwipeSheet } from '@/components/SwipeSheet';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Item, ItemActions, ItemContent, ItemDescription, ItemTitle } from '@/components/ui/item';
import { Label } from '@/components/ui/label';
import { DialogProps } from '@/contexts/DialogsProvider';
import { useWomenGap } from '@/tanstack/games';
import { FieldHint } from './EventFormParts';
import { parseIndex, type RosterPlayer } from './constellations/roster';
import { DEFAULT_START_INDEX, womenDefaultStartIndex } from '@/lib/startLevels';

export type GuestSheetPayload = {
  /** Guests who already played, to take over instead of creating the same person again. */
  guests: RosterPlayer[];
};

/** Sheet to add a guest to the constellations: name, start index and gender, or an existing guest with that name. */
export const GuestSheet = ({
  open,
  onClose,
  payload: { guests },
}: DialogProps<GuestSheetPayload, RosterPlayer | null>) => {
  const { t } = useTranslation();
  const womenGap = useWomenGap().data ?? 0;
  const [name, setName] = useState('');
  const [gender, setGender] = useState<'m' | 'w'>('m');
  // Follows the gender until the trainer types a number.
  const [typedIndex, setTypedIndex] = useState<string | null>(null);
  const indexText = typedIndex ?? String(gender === 'w' ? womenDefaultStartIndex(womenGap) : DEFAULT_START_INDEX);
  const index = parseIndex(indexText);

  const query = name.trim().toLowerCase();
  const matches =
    query.length >= 2 ? guests.filter((guest) => guest.name.toLowerCase().includes(query)).slice(0, 5) : [];

  const addNew = () => {
    const trimmed = name.trim();
    if (!trimmed || index === null) return;
    // A fresh player id: saving a round creates the guest player with this start index and gender.
    onClose({
      id: crypto.randomUUID(),
      name: trimmed,
      rating: index,
      gender,
      missing: true,
      guest: true,
      active: true,
      mustPlay: false,
    });
  };

  return (
    <SwipeSheet open={open} onClose={() => onClose(null)} title={t('events.constellations.guestSheet.title')}>
      <form
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          addNew();
        }}
      >
        <div className="flex flex-col gap-2">
          <Label htmlFor="constellations-guest-name">{t('events.constellations.guestName')}</Label>
          <Input
            id="constellations-guest-name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            autoComplete="off"
          />
        </div>

        {matches.length > 0 && (
          <div className="flex flex-col gap-2">
            <p className="text-xs text-muted-foreground">{t('events.constellations.guestSheet.existing')}</p>
            {matches.map((guest) => (
              <Item key={guest.id} variant="outline" size="sm">
                <ItemContent>
                  <ItemTitle className="truncate">{guest.name}</ItemTitle>
                  <ItemDescription>
                    {t('events.constellations.guestSheet.existingIndex', { index: Math.round(guest.rating) })}
                  </ItemDescription>
                </ItemContent>
                <ItemActions>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => onClose(guest)}
                    aria-label={t('events.constellations.guestSheet.takeOverName', { name: guest.name })}
                  >
                    {t('events.constellations.guestSheet.takeOver')}
                  </Button>
                </ItemActions>
              </Item>
            ))}
          </div>
        )}

        <div className="flex flex-col gap-2">
          <span className="text-sm font-medium">{t('events.constellations.guestSheet.gender')}</span>
          <SegmentedControl
            ariaLabel={t('events.constellations.guestSheet.gender')}
            value={gender}
            onChange={setGender}
            options={[
              { value: 'm', label: t('events.constellations.guestSheet.male') },
              { value: 'w', label: t('events.constellations.guestSheet.female') },
            ]}
          />
        </div>

        <div className="flex flex-col gap-2">
          <Label htmlFor="constellations-guest-index">{t('events.constellations.guestSheet.index')}</Label>
          <Input
            id="constellations-guest-index"
            type="number"
            inputMode="numeric"
            value={indexText}
            onChange={(event) => setTypedIndex(event.target.value)}
            aria-invalid={index === null}
            aria-describedby="constellations-guest-index-hint"
          />
          <div id="constellations-guest-index-hint">
            <FieldHint error={index === null}>
              {index === null
                ? t('events.constellations.indexInvalid')
                : t('events.constellations.guestSheet.indexHint')}
            </FieldHint>
          </div>
        </div>

        <Button type="submit" className="w-full" disabled={!name.trim() || index === null}>
          <UserPlus />
          {matches.length > 0 ? t('events.constellations.guestSheet.addAnyway') : t('events.constellations.addGuest')}
        </Button>
      </form>
    </SwipeSheet>
  );
};
