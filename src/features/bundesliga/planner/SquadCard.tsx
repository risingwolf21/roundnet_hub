import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { Switch } from '@/components/ui/switch';
import { cn } from '@/lib/utils';
import { ChevronDown } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { TeamLogo } from '../components/TeamLogo';
import type { Gender } from '../types';
import type { Planner, SquadPlayer } from './usePlanner';

/** My squad: who is there on the match day, and corrections of the guessed gender. */
export const SquadCard = ({ planner }: { planner: Planner }) => {
  const { t } = useTranslation();
  const { ownTeam, squad, presentPlayers, togglePresent, setGender } = planner;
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
            {squad.map((player) => (
              <SquadRow
                key={player.id}
                player={player}
                onTogglePresent={() => togglePresent(player.id)}
                onGender={(gender) => setGender(player.id, gender)}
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
  onTogglePresent,
  onGender,
}: {
  player: SquadPlayer;
  onTogglePresent: () => void;
  onGender: (gender: Gender) => void;
}) => (
  <div className={cn('flex items-center justify-between gap-2', !player.present && 'opacity-40')}>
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
);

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
