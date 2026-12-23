import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { cn } from '@/lib/utils';
import { useTranslation } from 'react-i18next';
import type { Gender, Player } from '../types';
import { ExceptionBadges } from './ExceptionBadges';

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
  const seated = players.find((player) => player.id === playerId);
  const labels = {
    [FREE]: t('bundesliga.freeSeat'),
    ...Object.fromEntries(players.map((player) => [player.id, `${player.name} (${player.rgIndex ?? '—'})`])),
  };
  return (
    <Select items={labels} value={playerId ?? FREE} onValueChange={(value) => onChange(value === FREE ? null : value)}>
      <SelectTrigger className="w-full h-9">
        <SelectValue placeholder={placeholder} />
        {seated && <ExceptionBadges exceptions={seated.exceptions} />}
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={FREE}>{t('bundesliga.freeSeat')}</SelectItem>
        {players.map((player) => (
          <SelectItem
            key={player.id}
            value={player.id}
            disabled={!!taken[player.id]}
            // A long name is cut off, so that the badges behind it stay visible.
            className="*:min-w-0 *:shrink"
          >
            <span className="flex min-w-0 items-center gap-2">
              <span className={cn('inline-block size-2 shrink-0 rounded-full', GENDER_DOT[player.gender])} />
              <span className="truncate">{player.name}</span>
              <span className="text-muted-foreground">{player.rgIndex ?? '—'}</span>
              {taken[player.id] ? (
                <span className="shrink-0 text-xs text-muted-foreground">
                  {t('bundesliga.playsAlready', { board: taken[player.id] })}
                </span>
              ) : (
                <ExceptionBadges exceptions={player.exceptions} />
              )}
            </span>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
};
