import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { Switch } from '@/components/ui/switch';
import { cn } from '@/lib/utils';
import { Check, ChevronDown } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { TeamLogo } from '../components/TeamLogo';
import type { Exception, Gender } from '../types';
import type { Planner, SquadPlayer } from './usePlanner';

/** My squad: who is there on the match day, corrections of the guessed gender, and who the 70 % rules limit. */
export const SquadCard = ({ planner }: { planner: Planner }) => {
  const { t } = useTranslation();
  const { ownTeam, exceptions, squad, presentPlayers, togglePresent, setGender, toggleException } = planner;
  return (
    <Collapsible defaultOpen>
      <Card>
        <CollapsibleTrigger className="w-full">
          <CardHeader className="pb-2 flex-row items-center justify-between">
            <CardTitle className="text-base flex items-center gap-2">
              {ownTeam?.logoUrl && (
                <TeamLogo name={ownTeam.name} logoUrl={ownTeam.logoUrl} alt={ownTeam.name} className="size-6" />
              )}
              {t('bundesliga.mySquad', { present: presentPlayers.length, total: squad.length })}
            </CardTitle>
            <ChevronDown className="size-4 text-muted-foreground" />
          </CardHeader>
        </CollapsibleTrigger>
        <CollapsibleContent>
          <CardContent className="flex flex-col gap-2">
            <p className="text-xs text-muted-foreground">{t('bundesliga.squadHint')}</p>
            {exceptions.map((exception) => (
              <p key={exception} className="text-xs text-muted-foreground">
                <span className="font-semibold">{t(`bundesliga.quota.${exception}.flag`)}:</span>{' '}
                {t(`bundesliga.quota.${exception}.meaning`)}
              </p>
            ))}
            {squad.map((player) => (
              <SquadRow
                key={player.id}
                player={player}
                exceptions={exceptions}
                onTogglePresent={() => togglePresent(player.id)}
                onGender={(gender) => setGender(player.id, gender)}
                onToggleException={(exception) => toggleException(player.id, exception)}
              />
            ))}
          </CardContent>
        </CollapsibleContent>
      </Card>
    </Collapsible>
  );
};

const SquadRow = ({
  player,
  exceptions,
  onTogglePresent,
  onGender,
  onToggleException,
}: {
  player: SquadPlayer;
  /** The marks this league needs. */
  exceptions: Exception[];
  onTogglePresent: () => void;
  onGender: (gender: Gender) => void;
  onToggleException: (exception: Exception) => void;
}) => (
  <div className={cn('flex flex-col gap-1.5', !player.present && 'opacity-40')}>
    <div className="flex items-center justify-between gap-2">
      <label className="flex items-center gap-2 min-w-0 cursor-pointer">
        <Switch checked={player.present} onCheckedChange={onTogglePresent} />
        <Avatar className="size-7">
          {player.avatarUrl && <AvatarImage src={player.avatarUrl} alt={player.name} />}
          <AvatarFallback>{player.name.slice(0, 2)}</AvatarFallback>
        </Avatar>
        <span className="truncate">{player.name}</span>
        <span className="text-muted-foreground text-sm shrink-0">{player.rgIndex ?? '—'}</span>
      </label>
      <GenderButtons gender={player.gender} onGender={onGender} />
    </div>
    {exceptions.length > 0 && <ExceptionButtons options={exceptions} player={player} onToggle={onToggleException} />}
  </div>
);

/** Marks the player as external or legionnaire. */
const ExceptionButtons = ({
  options,
  player,
  onToggle,
}: {
  options: Exception[];
  player: SquadPlayer;
  onToggle: (exception: Exception) => void;
}) => {
  const { t } = useTranslation();
  return (
    <div className="flex gap-2 pl-10">
      {options.map((exception) => {
        const isMarked = player.exceptions.includes(exception);
        const label = t(`bundesliga.quota.${exception}.flag`);
        return (
          <Button
            key={exception}
            variant="outline"
            className={cn('h-10 rounded-full px-4', isMarked && 'border-warning bg-warning/10 text-warning')}
            aria-pressed={isMarked}
            aria-label={`${label}: ${player.name}`}
            onClick={() => onToggle(exception)}
          >
            {isMarked && <Check />}
            {label}
          </Button>
        );
      })}
    </div>
  );
};

const GenderButtons = ({ gender, onGender }: { gender: Gender; onGender: (gender: Gender) => void }) => {
  const { t } = useTranslation();
  return (
    <div className="flex gap-1 shrink-0">
      {(['male', 'female', 'unknown'] as const).map((option) => (
        <Button
          key={option}
          size="icon-sm"
          variant={gender === option ? 'default' : 'outline'}
          onClick={() => onGender(option)}
        >
          {t(`bundesliga.gender.${option}`)}
        </Button>
      ))}
    </div>
  );
};
