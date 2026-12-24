import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { sideBar } from '@/components/list/ListParts';
import { Card, CardContent } from '@/components/ui/card';
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty';
import { Item } from '@/components/ui/item';
import { TabsContent } from '@/components/ui/tabs';
import { useDialogs } from '@/contexts/DialogsProvider';
import { cn } from '@/lib/utils';
import { EventsUserView } from '@/types/supabaseTypes';
import { Lock, Plus, Volleyball } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import ReportScore from '../../../games/ReportScore';

const MatchesTab = ({
  event,
  matches,
  readOnly = false,
}: {
  event: EventsUserView;
  matches: FullMatch[];
  readOnly?: boolean;
}) => {
  const { t } = useTranslation();
  const dialogs = useDialogs();
  const navigate = useNavigate();

  const addMatch = () => dialogs.open(ReportScore, { eventId: event.id });

  return (
    <TabsContent value="matches" className="m-0">
      <Card>
        <CardContent className="flex flex-col gap-3">
          {matches.length > 0 ? (
            <>
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold">{t('events.matchesTab.played', { count: matches.length })}</h3>
                {!readOnly && (
                  <Button variant="outline" onClick={addMatch}>
                    <Plus />
                    {t('events.matchesTab.addMatch')}
                  </Button>
                )}
              </div>
              {matches.map((match) => {
                const sets = (match.sets?.filter((set) => set) ?? []).map((set) => ({
                  id: set.id,
                  teamAWon: Number(set.team_a_score) > Number(set.team_b_score),
                  team_a_score: set.team_a_score,
                  team_b_score: set.team_b_score,
                }));
                const setsA = sets.filter((set) => set.teamAWon).length;
                const setsB = sets.length - setsA;

                return (
                  <Item
                    key={match.id}
                    variant="outline"
                    className={cn('cursor-pointer p-3', sideBar(setsA !== setsB ? 'success' : 'neutral'))}
                    onClick={() => navigate(`/matches/${match.id}`)}
                  >
                    <div className="flex w-full items-center gap-3">
                      <div className="min-w-0 flex-1 text-sm">
                        <div className={cn('truncate', setsA > setsB && 'font-bold')}>{match.team_a_name}</div>
                        <div className={cn('truncate', setsB > setsA && 'font-bold')}>{match.team_b_name}</div>
                        {(!match.rated || !match.is_public) && (
                          <div className="mt-1.5 flex flex-wrap gap-1.5">
                            {!match.rated && <Badge variant="outline">{t('games.list.unrated')}</Badge>}
                            {!match.is_public && (
                              <Badge variant="outline">
                                <Lock />
                                {t('games.list.private')}
                              </Badge>
                            )}
                          </div>
                        )}
                      </div>
                      <div className="flex shrink-0 items-center gap-2 text-sm tabular-nums text-muted-foreground">
                        {sets.map((set) => (
                          <div key={set.id} className="w-6 text-center">
                            <div className={cn(set.teamAWon && 'font-bold text-foreground')}>{set.team_a_score}</div>
                            <div className={cn(!set.teamAWon && 'font-bold text-foreground')}>{set.team_b_score}</div>
                          </div>
                        ))}
                        <div
                          className="w-7 border-l pl-2 text-center text-base font-bold text-foreground"
                          aria-label={t('events.matchesTab.setScore', { a: setsA, b: setsB })}
                        >
                          <div>{setsA}</div>
                          <div>{setsB}</div>
                        </div>
                      </div>
                    </div>
                  </Item>
                );
              })}
            </>
          ) : (
            <Empty className="p-4">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <Volleyball />
                </EmptyMedia>
                <EmptyTitle>{t('events.matchesTab.emptyTitle')}</EmptyTitle>
                <EmptyDescription>{t('events.matchesTab.emptyDescription')}</EmptyDescription>
              </EmptyHeader>
              {!readOnly && (
                <Button onClick={addMatch}>
                  <Plus />
                  {t('events.matchesTab.addMatch')}
                </Button>
              )}
            </Empty>
          )}
        </CardContent>
      </Card>
    </TabsContent>
  );
};

export default MatchesTab;
