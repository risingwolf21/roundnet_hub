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
import type { RosterPlayer } from './ConstellationsBoard';
import { DEFAULT_START_LEVEL, START_LEVELS, StartLevel, StartLevelIndexes, startIndexOf } from '@/features/games/startLevels';

export type GuestSheetPayload = {
  /** Guests who already played, to take over instead of creating the same person again. */
  guests: RosterPlayer[];
  levels: StartLevelIndexes;
};

/** Sheet to add a guest to the constellations: name, start level and gender, or an existing guest with that name. */
export const GuestSheet = ({
  open,
  onClose,
  payload: { guests, levels },
}: DialogProps<GuestSheetPayload, RosterPlayer | null>) => {
  const { t } = useTranslation();
  const [name, setName] = useState('');
  const [level, setLevel] = useState<StartLevel>(DEFAULT_START_LEVEL);
  const [gender, setGender] = useState<'m' | 'w'>('m');

  const query = name.trim().toLowerCase();
  const matches = query.length >= 2 ? guests.filter((g) => g.name.toLowerCase().includes(query)).slice(0, 5) : [];

  const addNew = () => {
    const trimmed = name.trim();
    if (!trimmed) return;
    // A fresh player id: saving a round creates the guest player with this start index and gender.
    onClose({
      id: crypto.randomUUID(),
      name: trimmed,
      rating: startIndexOf(levels, level, gender),
      level,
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
        onSubmit={(e) => {
          e.preventDefault();
          addNew();
        }}
      >
        <div className="flex flex-col gap-2">
          <Label htmlFor="constellations-guest-name">{t('events.constellations.guestName')}</Label>
          <Input
            id="constellations-guest-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            autoComplete="off"
          />
        </div>

        {matches.length > 0 && (
          <div className="flex flex-col gap-2">
            <p className="text-xs text-muted-foreground">{t('events.constellations.guestSheet.existing')}</p>
            {matches.map((g) => (
              <Item key={g.id} variant="outline" size="sm">
                <ItemContent>
                  <ItemTitle className="truncate">{g.name}</ItemTitle>
                  <ItemDescription>
                    {t('events.constellations.guestSheet.existingIndex', { index: Math.round(g.rating) })}
                  </ItemDescription>
                </ItemContent>
                <ItemActions>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => onClose(g)}
                    aria-label={t('events.constellations.guestSheet.takeOverName', { name: g.name })}
                  >
                    {t('events.constellations.guestSheet.takeOver')}
                  </Button>
                </ItemActions>
              </Item>
            ))}
          </div>
        )}

        <div className="flex flex-col gap-2">
          <span className="text-sm font-medium">{t('events.constellations.startLevel')}</span>
          <SegmentedControl
            ariaLabel={t('events.constellations.startLevel')}
            value={level}
            onChange={setLevel}
            options={START_LEVELS.map((l) => ({ value: l, label: t(`events.constellations.levels.${l}`) }))}
          />
          <p className="text-xs text-muted-foreground">
            {t('events.constellations.guestSheet.levelHint', { index: startIndexOf(levels, level, gender) })}
          </p>
        </div>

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

        <Button type="submit" className="w-full" disabled={!name.trim()}>
          <UserPlus />
          {matches.length > 0 ? t('events.constellations.guestSheet.addAnyway') : t('events.constellations.addGuest')}
        </Button>
      </form>
    </SwipeSheet>
  );
};
