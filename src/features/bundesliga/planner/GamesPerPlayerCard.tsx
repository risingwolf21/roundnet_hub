import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { AlertTriangle, Trophy } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { playTimeTone } from '../lineup';
import type { Planner } from './usePlanner';

/** How many games each present player gets over the whole match day, coloured by their fair share. */
export const GamesPerPlayerCard = ({ planner }: { planner: Planner }) => {
  const { t } = useTranslation();
  const { presentPlayers, gameCounts, gamesShare, faultyEncounterCount } = planner;
  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-base flex items-center justify-between">
          <span className="flex items-center gap-2">
            <Trophy className="size-4" /> {t('bundesliga.gamesPerPlayer')}
          </span>
          {faultyEncounterCount > 0 && (
            <Badge variant="destructive" className="flex items-center gap-1">
              <AlertTriangle className="size-3" /> {faultyEncounterCount}
            </Badge>
          )}
        </CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-2">
        <div className="flex flex-wrap gap-2">
          {presentPlayers.map((player) => {
            const gameCount = gameCounts[player.id] ?? 0;
            return (
              <Badge key={player.id} variant={playTimeTone(gameCount, gamesShare)}>
                {player.name}: {gameCount}
              </Badge>
            );
          })}
        </div>
        <p className="text-xs text-muted-foreground">
          {t('bundesliga.playTimeLegend', { share: oneDecimal(gamesShare) })}
        </p>
      </CardContent>
    </Card>
  );
};

const oneDecimal = (value: number) => Math.round(value * 10) / 10;
