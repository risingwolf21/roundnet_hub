import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { AlertTriangle, RotateCcw } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { hasErrors } from '../lineup';
import { emptyLineup } from '../types';
import { EncounterEditor } from './EncounterEditor';
import type { Planner } from './usePlanner';

/** One tab per opponent with our lineup against them; a warning sign marks a lineup with errors. */
export const LineupTabs = ({ planner }: { planner: Planner }) => {
  const { t } = useTranslation();
  const { encounters, presentPlayers, setLineup } = planner;
  const [selectedId, setSelectedId] = useState<string | null>(null);
  // Falls back to the first opponent when none is picked yet or the picked one was removed.
  const shown = encounters.find((encounter) => encounter.opponentTeamId === selectedId) ?? encounters[0];

  return (
    <Tabs value={shown.opponentTeamId} onValueChange={setSelectedId} className="w-full">
      <TabsList className="w-full">
        {encounters.map(({ opponent, issues }) => (
          <TabsTrigger key={opponent.id} value={opponent.id} className="flex-1">
            {opponent.name}
            {hasErrors(issues) && <AlertTriangle className="size-3 ml-1 text-destructive" />}
          </TabsTrigger>
        ))}
      </TabsList>
      {encounters.map(({ opponent, lineup, issues }) => (
        <TabsContent key={opponent.id} value={opponent.id} className="mt-3">
          <div className="flex justify-end mb-2">
            <Button size="sm" variant="ghost" onClick={() => setLineup(opponent.id, emptyLineup())}>
              <RotateCcw className="size-4 mr-1" /> {t('bundesliga.reset')}
            </Button>
          </div>
          <EncounterEditor
            opponent={opponent}
            myPlayers={presentPlayers}
            lineup={lineup}
            issues={issues}
            onChange={(changed) => setLineup(opponent.id, changed)}
          />
        </TabsContent>
      ))}
    </Tabs>
  );
};
