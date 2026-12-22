import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { cn } from '@/lib/utils';
import { useTranslation } from 'react-i18next';
import type { Gender, Player } from '../types';

/** The option of a free seat (a select needs a value for it). */
const FREE = '__none__';

const GENDER_DOT: Record<Gender, string> = {
  female: 'bg-pink-500',
  male: 'bg-blue-500',
  other: 'bg-muted-foreground',
  unknown: 'bg-muted-foreground',
};

/** Chooses who takes one seat of a board. Players who cannot take it are listed with the reason. */
export const SeatSelect = ({
  playerId,
  players,
  taken,
  onChange,
  placeholder,
}: {
  playerId: string | null;
  players: Player[];
  /** Players who already play a board this seat rules out, with that board. */
  taken: Record<string, string>;
  onChange: (playerId: string | null) => void;
  placeholder: string;
}) => {
  const { t } = useTranslation();
  const labels = {
    [FREE]: t('bundesliga.freeSeat'),
    ...Object.fromEntries(players.map((player) => [player.id, `${player.name} (${player.rgIndex ?? '—'})`])),
  };
  return (
    <Select items={labels} value={playerId ?? FREE} onValueChange={(value) => onChange(value === FREE ? null : value)}>
      <SelectTrigger className="w-full h-9">
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={FREE}>{t('bundesliga.freeSeat')}</SelectItem>
        {players.map((player) => (
          <SelectItem key={player.id} value={player.id} disabled={!!taken[player.id]}>
            <span className="flex items-center gap-2">
              <span className={cn('inline-block size-2 rounded-full', GENDER_DOT[player.gender])} />
              {player.name}
              <span className="text-muted-foreground">{player.rgIndex ?? '—'}</span>
              {taken[player.id] && (
                <span className="text-xs text-muted-foreground">
                  {t('bundesliga.playsAlready', { board: taken[player.id] })}
                </span>
              )}
            </span>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
};
