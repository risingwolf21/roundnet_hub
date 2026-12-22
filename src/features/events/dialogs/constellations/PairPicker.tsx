import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { RosterPlayer } from './roster';
import { pairKey } from './rounds';
import { Team } from './types';

/** Pairs of players for a rule (fixed teams, opponents): the list with remove buttons and two pickers to add one. */
export const PairPicker = ({
  pairs,
  candidates,
  nameOf,
  labels,
  canPair = () => true,
  onChange,
}: {
  pairs: Team[];
  candidates: RosterPlayer[];
  nameOf: (id: string) => string;
  /** Translation keys. */
  labels: { player: string; add: string; remove: string };
  /** Whether two players may form a pair; the other picker only offers those who may. */
  canPair?: (a: string, b: string) => boolean;
  onChange: (pairs: Team[]) => void;
}) => {
  const { t } = useTranslation();
  const [first, setFirst] = useState('');
  const [second, setSecond] = useState('');

  /** Who can be picked next to the player in the other picker. */
  const candidatesFor = (partnerId: string) =>
    candidates.filter(({ id }) => id !== partnerId && (!partnerId || canPair(id, partnerId)));

  const addPair = () => {
    onChange([...pairs, [first, second]]);
    setFirst('');
    setSecond('');
  };
  const removePair = (removed: Team) => onChange(pairs.filter((pair) => pairKey(...pair) !== pairKey(...removed)));

  return (
    <div className="flex flex-col gap-2">
      {pairs.map((pair) => {
        const names = pair.map(nameOf).join(' + ');
        return (
          <div key={pairKey(...pair)} className="flex items-center gap-2">
            <span className="min-w-0 flex-1 truncate text-sm">{names}</span>
            <Button
              variant="outline"
              size="icon-lg"
              aria-label={t(labels.remove, { names })}
              onClick={() => removePair(pair)}
            >
              <Trash2 />
            </Button>
          </div>
        );
      })}
      <div className="flex items-center gap-2">
        <PlayerSelect
          label={t(labels.player, { number: 1 })}
          value={first}
          players={candidates}
          selectable={candidatesFor(second)}
          onChange={setFirst}
        />
        <PlayerSelect
          label={t(labels.player, { number: 2 })}
          value={second}
          players={candidates}
          selectable={candidatesFor(first)}
          onChange={setSecond}
        />
        <Button
          variant="outline"
          size="icon-lg"
          aria-label={t(labels.add)}
          disabled={!first || !second}
          onClick={addPair}
        >
          <Plus />
        </Button>
      </div>
    </div>
  );
};

const PlayerSelect = ({
  label,
  value,
  players,
  selectable,
  onChange,
}: {
  label: string;
  value: string;
  /** Everyone whose name may have to be shown. */
  players: RosterPlayer[];
  /** Everyone in the list to choose from. */
  selectable: RosterPlayer[];
  onChange: (id: string) => void;
}) => (
  <Select
    value={value || null}
    items={Object.fromEntries(players.map((player) => [player.id, player.name]))}
    onValueChange={(id) => onChange(id as string)}
  >
    <SelectTrigger className="min-w-0 flex-1" aria-label={label}>
      <SelectValue placeholder={label} />
    </SelectTrigger>
    <SelectContent>
      {selectable.map((player) => (
        <SelectItem key={player.id} value={player.id}>
          {player.name}
        </SelectItem>
      ))}
    </SelectContent>
  </Select>
);
