import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Item, ItemActions, ItemContent, ItemDescription, ItemTitle } from '@/components/ui/item';
import { Switch } from '@/components/ui/switch';
import { useDialogs } from '@/contexts/DialogsProvider';
import { cn } from '@/lib/utils';
import { captureException } from '@sentry/react';
import { Pin, Plus, Trash2, TriangleAlert, UserPlus, Users } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { FormSection } from '../EventFormParts';
import { GuestSheet } from '../GuestSheet';
import { fetchGuestsNotIn, fetchRoster, parseIndex, RosterPlayer } from './roster';

/** Everyone who can be drawn: add people, switch them on and off, change their index or make them play for sure. */
export const PlayersSection = ({
  roster,
  onChange,
  gamesToday,
  freePlayers,
}: {
  roster: RosterPlayer[];
  onChange: (roster: RosterPlayer[]) => void;
  /** Number of games by player id. */
  gamesToday: Map<string, number>;
  /** Any player can be removed once switched off (guests always can). */
  freePlayers: boolean;
}) => {
  const { t } = useTranslation();
  const { addPlayers, addGuest } = useAddPlayers(roster, onChange);
  const activeCount = roster.filter((player) => player.active).length;
  const withoutIndexCount = roster.filter((player) => player.missing && !player.guest).length;

  const hintKey = () => {
    if (freePlayers) return 'events.constellations.playersHintFree';
    if (roster.some((player) => player.guest)) return 'events.constellations.playersHintGuests';
    return 'events.constellations.playersHint';
  };

  return (
    <FormSection icon={Users} title={t('events.constellations.players', { active: activeCount, total: roster.length })}>
      <div className="grid grid-cols-2 gap-2">
        <Button variant="outline" onClick={addPlayers}>
          <Plus />
          {t('events.constellations.addPlayer')}
        </Button>
        <Button variant="outline" onClick={addGuest}>
          <UserPlus />
          {t('events.constellations.addGuest')}
        </Button>
      </div>
      {withoutIndexCount > 0 && (
        <Alert variant="warning">
          <TriangleAlert />
          <AlertDescription>{t('events.constellations.missingIndex', { count: withoutIndexCount })}</AlertDescription>
        </Alert>
      )}
      <div className="flex flex-col">
        {roster.map((player) => (
          <PlayerRow
            key={player.id}
            player={player}
            gamesToday={gamesToday.get(player.id) ?? 0}
            removable={freePlayers || !!player.guest}
            onChange={(changes) =>
              onChange(roster.map((other) => (other.id === player.id ? { ...other, ...changes } : other)))
            }
            onRemove={() => onChange(roster.filter((other) => other.id !== player.id))}
          />
        ))}
      </div>
      <p className="text-xs text-muted-foreground">{t(hintKey())}</p>
    </FormSection>
  );
};

/** The dialogs that add people with an account, or guests without one. */
const useAddPlayers = (roster: RosterPlayer[], onChange: (roster: RosterPlayer[]) => void) => {
  const { t } = useTranslation();
  const dialogs = useDialogs();

  const isNew = (player: RosterPlayer) => !roster.some((other) => other.id === player.id);

  const showLoadError = (error: unknown) => {
    captureException(error);
    toast.error(t('events.constellations.loadPlayersFailed'));
  };

  const pickPlayers = async () => {
    const guests = await fetchGuestsNotIn(roster);
    const picked = await dialogs.selectMultipleUser(
      roster.map((player) => player.id),
      { guests: guests.map(({ id, name }) => ({ id, name })) }
    );
    if (!picked?.length) return;

    const pickedGuests = guests.filter((guest) => picked.some((user) => user.id === guest.id));
    const pickedUsers = picked.filter((user) => !pickedGuests.some((guest) => guest.id === user.id));
    const players = await fetchRoster(pickedUsers.map((user) => ({ id: user.id, name: user.name ?? '' })));
    onChange([...roster, ...players.filter(isNew), ...pickedGuests]);
  };

  const createGuest = async () => {
    const guest = await dialogs.open(GuestSheet, { guests: await fetchGuestsNotIn(roster) });
    if (guest && isNew(guest)) onChange([...roster, guest]);
  };

  return {
    addPlayers: () => pickPlayers().catch(showLoadError),
    addGuest: () => createGuest().catch(showLoadError),
  };
};

const PlayerRow = ({
  player,
  gamesToday,
  removable,
  onChange,
  onRemove,
}: {
  player: RosterPlayer;
  gamesToday: number;
  removable: boolean;
  onChange: (changes: Partial<RosterPlayer>) => void;
  onRemove: () => void;
}) => {
  const { t } = useTranslation();
  const { name, active, mustPlay, rating, hubIndex } = player;
  const isIndexChanged = hubIndex !== undefined && Math.round(rating) !== hubIndex;

  return (
    <Item size="sm" className={cn('px-0', !active && 'opacity-60')}>
      <ItemContent>
        <ItemTitle className="truncate">{name}</ItemTitle>
        <ItemDescription>
          {active
            ? t('events.constellations.gamesToday', { count: gamesToday })
            : t('events.constellations.notPlaying')}
        </ItemDescription>
      </ItemContent>
      <ItemActions className="gap-2">
        {isIndexChanged && <del className="text-sm text-muted-foreground tabular-nums">{hubIndex}</del>}
        <IndexInput
          value={rating}
          label={t('events.constellations.indexOf', { name })}
          onChange={(newRating) => onChange({ rating: newRating })}
        />
        {removable && !active ? (
          <Button
            variant="ghost"
            size="icon-lg"
            aria-label={t('events.constellations.removePlayer', { name })}
            onClick={onRemove}
          >
            <Trash2 />
          </Button>
        ) : (
          <Button
            variant={mustPlay ? 'secondary' : 'ghost'}
            size="icon-lg"
            className={cn(mustPlay && 'text-primary')}
            aria-pressed={mustPlay}
            aria-label={t('events.constellations.mustPlay', { name })}
            disabled={!active}
            onClick={() => onChange({ mustPlay: !mustPlay })}
          >
            <Pin />
          </Button>
        )}
        <Switch
          checked={active}
          aria-label={t('events.constellations.plays', { name })}
          onCheckedChange={(plays) => onChange({ active: plays, mustPlay: plays && mustPlay })}
        />
      </ItemActions>
    </Item>
  );
};

/** The index of a roster player, changed for this session only (for a new guest it becomes their start index). */
const IndexInput = ({
  value,
  label,
  onChange,
}: {
  value: number;
  label: string;
  onChange: (value: number) => void;
}) => {
  // Set only while typing; the change counts when leaving the field.
  const [typedText, setTypedText] = useState<string | null>(null);
  const text = typedText ?? String(Math.round(value));

  const commit = () => {
    const index = parseIndex(text);
    if (index !== null && index !== Math.round(value)) onChange(index);
    setTypedText(null);
  };

  return (
    <Input
      type="number"
      inputMode="numeric"
      className="w-20 text-right tabular-nums"
      aria-label={label}
      aria-invalid={parseIndex(text) === null}
      value={text}
      onChange={(event) => setTypedText(event.target.value)}
      onBlur={commit}
      onKeyDown={(event) => event.key === 'Enter' && event.currentTarget.blur()}
    />
  );
};
