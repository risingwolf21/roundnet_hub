import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { captureException } from '@sentry/react';
import { Pin, Plus, Settings2, Shuffle, Trash2, TriangleAlert, Users } from 'lucide-react';
import { toast } from 'sonner';

import { ListError, ListSkeleton, SegmentedControl, sideBar } from '@/components/list/ListParts';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog, DialogBody, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from '@/components/ui/empty';
import { Input } from '@/components/ui/input';
import { Item, ItemActions, ItemContent, ItemDescription, ItemTitle } from '@/components/ui/item';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Spinner } from '@/components/ui/spinner';
import { Switch } from '@/components/ui/switch';
import { DialogProps, useDialogs } from '@/contexts/DialogsProvider';
import { cn } from '@/lib/utils';
import { GamesRepository, userIdOfPlayer } from '@/repository/GamesRepository';
import { useEventMatches } from '@/tanstack/events';
import { EventsUserView } from '@/types/supabaseTypes';
import { FormSection, ToggleRow } from './EventFormParts';
import {
  Draw,
  generateRound,
  historyStats,
  Level,
  Match,
  matchStats,
  pairKey,
  roundsFromGames,
  Team,
} from './constellationGenerator';

type ConstellationCreationDialogProps = {
  users: { id: string; name: string }[];
  event: EventsUserView;
};

type RosterPlayer = {
  /** Player id; for users without a player yet their user id (the match RPC then creates the player). */
  id: string;
  name: string;
  rating: number;
  gender: string;
  /** No player data yet, the trainer may enter a start value. */
  missing: boolean;
  active: boolean;
  mustPlay: boolean;
};

type Settings = {
  level: Level;
  satOutMustPlay: boolean;
  genderRule: boolean;
  genderMode: 'mixed' | 'separate';
  fixedTeamsOn: boolean;
  fixedTeams: Team[];
};

const DEFAULT_SETTINGS: Settings = {
  level: 'homogeneous',
  satOutMustPlay: true,
  genderRule: false,
  genderMode: 'mixed',
  fixedTeamsOn: false,
  fixedTeams: [],
};

const matchKey = (m: Match) => m.flat().join(',');
const firstName = (name: string) => name.split(' ')[0];

export const ConstellationCreationDialog = ({
  payload,
  open,
  onClose,
}: DialogProps<ConstellationCreationDialogProps, null>) => {
  const { t } = useTranslation();
  const dialogs = useDialogs();
  const games = useEventMatches(payload.event.id);

  const [roster, setRoster] = useState<RosterPlayer[] | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [draw, setDraw] = useState<Draw | null>(null);
  const [pinned, setPinned] = useState<Match[]>([]);
  const [viewedRound, setViewedRound] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [teamPick, setTeamPick] = useState<[string, string]>(['', '']);

  const loadRoster = async () => {
    setLoadError(false);
    try {
      setRoster(await fetchRoster(payload.users));
    } catch (error) {
      captureException(error);
      setLoadError(true);
    }
  };

  useEffect(() => {
    loadRoster();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [payload.users]);

  const history = useMemo(() => roundsFromGames(gamesToRounds(games.data ?? [])), [games.data]);
  const stats = useMemo(() => historyStats(history), [history]);

  const names = useMemo(() => {
    const map = new Map<string, string>();
    for (const g of games.data ?? []) {
      for (const p of [g.a_player_1, g.a_player_2, g.b_player_1, g.b_player_2]) {
        if (p?.display_name) map.set(p.player, p.display_name);
      }
    }
    roster?.forEach((p) => map.set(p.id, p.name));
    return map;
  }, [games.data, roster]);
  const nameOf = (id: string) => firstName(names.get(id) ?? '?');
  const ratingOf = (id: string) => roster?.find((p) => p.id === id)?.rating ?? 1000;

  /** Draws a new round from the given state; pinned matches stay as long as their players still play. */
  const redraw = (next: { roster?: RosterPlayer[]; settings?: Settings; history?: Match[][]; pinned?: Match[] } = {}) => {
    const r = next.roster ?? roster;
    if (!r) return;
    const result = drawRound(r, next.settings ?? settings, next.history ?? history, next.pinned ?? pinned);
    setPinned(result.pinned);
    setDraw(result.draw);
  };

  // Drawn once when players and saved rounds are first known; every later change goes through redraw().
  const firstDraw = useMemo(
    () => (roster && games.isSuccess ? drawRound(roster, DEFAULT_SETTINGS, history, []).draw : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [roster === null, games.isSuccess]
  );
  const current = draw ?? firstDraw;

  const patchSettings = (patch: Partial<Settings>) => {
    const next = { ...settings, ...patch };
    setSettings(next);
    redraw({ settings: next });
  };

  const patchPlayer = (id: string, patch: Partial<RosterPlayer>, regenerate = true) => {
    if (!roster) return;
    const next = roster.map((p) => (p.id === id ? { ...p, ...patch } : p));
    setRoster(next);
    if (regenerate) redraw({ roster: next });
  };

  const addPlayers = async () => {
    if (!roster) return;
    const users = await dialogs.selectMultipleUser(roster.map((p) => p.id));
    if (!users?.length) return;
    try {
      const added = (await fetchRoster(users.map((u) => ({ id: u.id, name: u.name ?? '' })))).filter(
        (p) => !roster.some((r) => r.id === p.id)
      );
      const next = [...roster, ...added];
      setRoster(next);
      redraw({ roster: next });
    } catch (error) {
      captureException(error);
      toast.error(t('events.constellations.loadPlayersFailed'));
    }
  };

  const togglePin = (m: Match) => {
    const key = matchKey(m);
    setPinned((prev) => (prev.some((x) => matchKey(x) === key) ? prev.filter((x) => matchKey(x) !== key) : [...prev, m]));
  };

  const saveRound = async () => {
    if (!current?.matches.length) return;
    const number = history.length + 1;
    setSaving(true);
    const failed: string[] = [];
    for (const [a, b] of current.matches) {
      try {
        const team = ([p1, p2]: Team) => ({
          name: `${nameOf(p1)}/${nameOf(p2)}`,
          player_1: p1,
          player_1_rating: ratingOf(p1),
          player_2: p2,
          player_2_rating: ratingOf(p2),
        });
        await GamesRepository.reportScores({
          sets: [],
          team_a: team(a),
          team_b: team(b),
          event: payload.event.id,
          is_public: true,
          player_names: Object.fromEntries([...a, ...b].map((id) => [id, names.get(id) ?? ''])),
        });
      } catch (error) {
        captureException(error, { extra: { match: [a, b], eventId: payload.event.id } });
        failed.push((error as Error).message);
      }
    }
    const { data } = await games.refetch();
    const nextHistory = roundsFromGames(gamesToRounds(data ?? []));
    redraw({ history: nextHistory, pinned: [] });
    setViewedRound(null);
    setSaving(false);
    if (failed.length) toast.error(t('events.constellations.saveFailed', { count: failed.length, message: failed[0] }));
    else toast.success(t('events.constellations.roundSaved', { number }));
  };

  const active = roster?.filter((p) => p.active) ?? [];
  const missing = roster?.filter((p) => p.missing) ?? [];
  const draftNumber = history.length + 1;
  const shown = viewedRound === null ? current : { matches: history[viewedRound] ?? [], bench: [] };
  const isDraft = viewedRound === null;
  const loading = (!roster && !loadError) || games.isPending;
  const fixedIds = new Set(settings.fixedTeams.flat());
  const teamCandidates = active.filter((p) => !fixedIds.has(p.id));

  return (
    <Dialog open={open} onOpenChange={(isOpen) => !isOpen && onClose(null)}>
      <DialogContent variant={'fullscreen'}>
        <DialogHeader variant={'appbar'}>
          <div className='flex min-w-0 flex-1 flex-col'>
            <DialogTitle>{t('events.constellations.title')}</DialogTitle>
            <DialogDescription className='truncate text-xs'>
              {t('events.constellations.subtitle', { title: payload.event.title, count: payload.users.length })}
            </DialogDescription>
          </div>
          <DialogClose />
        </DialogHeader>
        <DialogBody className='bg-muted/30 p-0'>
          <div className='mx-auto flex w-full max-w-3xl flex-col gap-3 p-3 pb-6'>
            {loading && <ListSkeleton rows={4} />}
            {(loadError || games.isError) && (
              <ListError
                title={t('events.constellations.loadPlayersFailed')}
                retryLabel={t('common.retry')}
                onRetry={() => (loadError ? loadRoster() : games.refetch())}
              />
            )}

            {!loading && roster && games.isSuccess && (
              <>
                <section className='grid grid-cols-3 gap-2 rounded-xl border bg-card p-3 text-center'>
                  <Stat value={active.length} label={t('events.constellations.statPlayers')} />
                  <Stat value={shown?.matches.length ?? 0} label={t('events.constellations.statMatches')} />
                  <Stat value={shown?.bench.length ?? 0} label={t('events.constellations.statBench')} />
                </section>

                {history.length > 0 && (
                  <SegmentedControl
                    ariaLabel={t('events.constellations.rounds')}
                    value={viewedRound === null ? 'draft' : String(viewedRound)}
                    onChange={(v) => setViewedRound(v === 'draft' ? null : Number(v))}
                    options={[
                      ...history.map((_, i) => ({ value: String(i), label: t('events.constellations.savedRound', { number: i + 1 }) })),
                      { value: 'draft', label: t('events.constellations.round', { number: draftNumber }) },
                    ]}
                  />
                )}

                {isDraft && (
                  <div className='flex flex-col gap-1.5'>
                    <SegmentedControl<Level>
                      ariaLabel={t('events.constellations.level')}
                      value={settings.level}
                      onChange={(level) => patchSettings({ level })}
                      options={[
                        { value: 'homogeneous', label: t('events.constellations.homogeneous') },
                        { value: 'mixed', label: t('events.constellations.mixed') },
                      ]}
                    />
                    <p className='px-1 text-xs text-muted-foreground'>
                      {settings.level === 'homogeneous' ? t('events.constellations.homogeneousHint') : t('events.constellations.mixedHint')}
                    </p>
                  </div>
                )}

                {!isDraft && (
                  <Alert variant='info'>
                    <AlertDescription>{t('events.constellations.savedRoundHint')}</AlertDescription>
                  </Alert>
                )}

                {shown && shown.matches.length === 0 ? (
                  <Empty className='rounded-xl border bg-card'>
                    <EmptyHeader>
                      <EmptyTitle>{t('events.constellations.notEnoughPlayers')}</EmptyTitle>
                      <EmptyDescription>{t('events.constellations.notEnoughPlayersHint')}</EmptyDescription>
                    </EmptyHeader>
                  </Empty>
                ) : (
                  <div className='flex flex-col gap-2' aria-label={t('events.constellations.matches')} role='list'>
                    {shown?.matches.map((m, i) => {
                      const isPinned = isDraft && pinned.some((x) => matchKey(x) === matchKey(m));
                      const { average, delta } = matchStats(m, ratingOf);
                      const repeats = isDraft ? m.filter((team) => stats.partners.has(pairKey(...team))) : [];
                      return (
                        <Item
                          key={matchKey(m)}
                          role='listitem'
                          variant='outline'
                          className={cn('flex-col items-stretch gap-2 bg-card py-2.5', sideBar(isPinned ? 'warning' : 'primary'))}
                        >
                          <div className='flex min-w-0 items-center gap-2 text-xs text-muted-foreground'>
                            <span className='text-sm font-semibold text-foreground'>{t('events.constellations.court', { number: i + 1 })}</span>
                            {isPinned && <Badge variant='warning'>{t('events.constellations.pinned')}</Badge>}
                            {repeats.map((team) => (
                              <Badge key={pairKey(...team)} variant='warning' className='truncate'>
                                {t('events.constellations.againTogether', { names: team.map(nameOf).join(' + ') })}
                              </Badge>
                            ))}
                            <span className='ml-auto shrink-0 tabular-nums'>{t('events.constellations.matchStats', { average, delta })}</span>
                            {isDraft && (
                              <Button
                                variant='outline'
                                size='icon-lg'
                                className={cn('shrink-0', isPinned && 'border-warning bg-warning/10')}
                                aria-pressed={isPinned}
                                aria-label={t('events.constellations.pin')}
                                onClick={() => togglePin(m)}
                              >
                                <Pin />
                              </Button>
                            )}
                          </div>
                          <div className='grid grid-cols-[1fr_auto_1fr] items-center gap-2 text-sm font-medium'>
                            <TeamNames team={m[0]} nameOf={nameOf} />
                            <span className='text-xs font-semibold text-muted-foreground'>{t('events.constellations.versus')}</span>
                            <TeamNames team={m[1]} nameOf={nameOf} className='text-right' />
                          </div>
                        </Item>
                      );
                    })}
                  </div>
                )}

                {isDraft && !!current?.bench.length && (
                  <div className='flex flex-col gap-1.5'>
                    <div className='flex items-center justify-between px-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground'>
                      <span>{t('events.constellations.bench')}</span>
                      <span>{current.bench.length}</span>
                    </div>
                    <div className='flex flex-wrap items-center gap-1.5'>
                      {current.bench.map((id) => (
                        <Badge key={id} variant='secondary' className='h-7 px-3 text-sm'>{nameOf(id)}</Badge>
                      ))}
                      {settings.satOutMustPlay && <span className='text-xs text-muted-foreground'>{t('events.constellations.benchHint', { count: current.bench.length })}</span>}
                    </div>
                  </div>
                )}

                {isDraft && (
                  <>
                    <FormSection icon={Settings2} title={t('events.constellations.rules')}>
                      <ToggleRow
                        id='constellations-sat-out'
                        title={t('events.constellations.satOutMustPlay')}
                        description={t('events.constellations.satOutMustPlayHint')}
                        checked={settings.satOutMustPlay}
                        onCheckedChange={(satOutMustPlay) => patchSettings({ satOutMustPlay })}
                      />
                      <ToggleRow
                        id='constellations-gender'
                        title={t('events.constellations.genderRule')}
                        description={t('events.constellations.genderRuleHint')}
                        checked={settings.genderRule}
                        onCheckedChange={(genderRule) => patchSettings({ genderRule })}
                      >
                        <SegmentedControl<'mixed' | 'separate'>
                          ariaLabel={t('events.constellations.genderRule')}
                          value={settings.genderMode}
                          onChange={(genderMode) => patchSettings({ genderMode })}
                          options={[
                            { value: 'mixed', label: t('events.constellations.genderMixed') },
                            { value: 'separate', label: t('events.constellations.genderSeparate') },
                          ]}
                        />
                      </ToggleRow>
                      <ToggleRow
                        id='constellations-fixed-teams'
                        title={t('events.constellations.fixedTeams')}
                        description={t('events.constellations.fixedTeamsHint', { count: settings.fixedTeams.length })}
                        checked={settings.fixedTeamsOn}
                        onCheckedChange={(fixedTeamsOn) => patchSettings({ fixedTeamsOn })}
                      >
                        <div className='flex flex-col gap-2'>
                          {settings.fixedTeams.map((team) => (
                            <div key={pairKey(...team)} className='flex items-center gap-2'>
                              <span className='min-w-0 flex-1 truncate text-sm'>{team.map(nameOf).join(' + ')}</span>
                              <Button
                                variant='outline'
                                size='icon-lg'
                                aria-label={t('events.constellations.removeTeam', { names: team.map(nameOf).join(' + ') })}
                                onClick={() => patchSettings({ fixedTeams: settings.fixedTeams.filter((x) => pairKey(...x) !== pairKey(...team)) })}
                              >
                                <Trash2 />
                              </Button>
                            </div>
                          ))}
                          <div className='flex items-center gap-2'>
                            {[0, 1].map((slot) => (
                              <Select
                                key={slot}
                                value={teamPick[slot] || null}
                                items={Object.fromEntries(teamCandidates.map((p) => [p.id, p.name]))}
                                onValueChange={(v) => setTeamPick((prev) => (slot === 0 ? [v as string, prev[1]] : [prev[0], v as string]))}
                              >
                                <SelectTrigger className='min-w-0 flex-1' aria-label={t('events.constellations.teamPlayer', { number: slot + 1 })}>
                                  <SelectValue placeholder={t('events.constellations.teamPlayer', { number: slot + 1 })} />
                                </SelectTrigger>
                                <SelectContent>
                                  {teamCandidates
                                    .filter((p) => p.id !== teamPick[slot === 0 ? 1 : 0])
                                    .map((p) => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}
                                </SelectContent>
                              </Select>
                            ))}
                            <Button
                              variant='outline'
                              size='icon-lg'
                              aria-label={t('events.constellations.addTeam')}
                              disabled={!teamPick[0] || !teamPick[1]}
                              onClick={() => {
                                patchSettings({ fixedTeams: [...settings.fixedTeams, teamPick] });
                                setTeamPick(['', '']);
                              }}
                            >
                              <Plus />
                            </Button>
                          </div>
                        </div>
                      </ToggleRow>
                    </FormSection>

                    <FormSection icon={Users} title={t('events.constellations.players', { active: active.length, total: roster.length })}>
                      <Button variant='outline' className='w-full' onClick={addPlayers}>
                        <Plus />
                        {t('events.constellations.addPlayer')}
                      </Button>
                      {missing.length > 0 && (
                        <Alert variant='warning'>
                          <TriangleAlert />
                          <AlertDescription>{t('events.constellations.missingIndex', { count: missing.length })}</AlertDescription>
                        </Alert>
                      )}
                      <div className='flex flex-col'>
                        {roster.map((p) => (
                          <Item key={p.id} size='sm' className={cn('px-0', !p.active && 'opacity-60')}>
                            <ItemContent>
                              <ItemTitle className='truncate'>{p.name}</ItemTitle>
                              <ItemDescription>
                                {!p.active
                                  ? t('events.constellations.notPlaying')
                                  : t('events.constellations.gamesToday', { count: stats.games.get(p.id) ?? 0 })}
                              </ItemDescription>
                            </ItemContent>
                            <ItemActions className='gap-2'>
                              {p.missing ? (
                                <Input
                                  type='number'
                                  inputMode='numeric'
                                  className='w-20'
                                  aria-label={t('events.constellations.startIndex', { name: p.name })}
                                  placeholder='1000'
                                  onChange={(e) => {
                                    const parsed = Number.parseInt(e.target.value);
                                    patchPlayer(p.id, { rating: Number.isNaN(parsed) || parsed < 0 ? 1000 : parsed }, false);
                                  }}
                                  onBlur={() => redraw()}
                                />
                              ) : (
                                <span className='w-12 text-right text-sm font-semibold tabular-nums'>{Math.round(p.rating)}</span>
                              )}
                              <Button
                                variant={p.mustPlay ? 'secondary' : 'ghost'}
                                size='icon-lg'
                                className={cn(p.mustPlay && 'text-primary')}
                                aria-pressed={p.mustPlay}
                                aria-label={t('events.constellations.mustPlay', { name: p.name })}
                                disabled={!p.active}
                                onClick={() => patchPlayer(p.id, { mustPlay: !p.mustPlay })}
                              >
                                <Pin />
                              </Button>
                              <Switch
                                checked={p.active}
                                aria-label={t('events.constellations.plays', { name: p.name })}
                                onCheckedChange={(val) => patchPlayer(p.id, { active: val, mustPlay: val && p.mustPlay })}
                              />
                            </ItemActions>
                          </Item>
                        ))}
                      </div>
                      <p className='text-xs text-muted-foreground'>{t('events.constellations.playersHint')}</p>
                    </FormSection>
                  </>
                )}
              </>
            )}
          </div>
        </DialogBody>
        {isDraft && roster && games.isSuccess && (
          <DialogFooter variant={'fullscreen'} className='flex-row gap-2'>
            <Button variant='outline' className='flex-1 md:flex-none' onClick={() => redraw()} disabled={saving || active.length < 4}>
              <Shuffle />
              {t('events.constellations.shuffle')}
            </Button>
            <Button className='flex-1 md:flex-none md:min-w-48' onClick={saveRound} disabled={saving || !current?.matches.length}>
              {saving && <Spinner />}
              {t('events.constellations.saveRound', { number: draftNumber })}
            </Button>
          </DialogFooter>
        )}
      </DialogContent>
    </Dialog>
  );
};

const Stat = ({ value, label }: { value: number; label: string }) => (
  <div className='flex flex-col'>
    <span className='text-lg font-bold tabular-nums'>{value}</span>
    <span className='text-xs text-muted-foreground'>{label}</span>
  </div>
);

const TeamNames = ({ team, nameOf, className }: { team: Team; nameOf: (id: string) => string; className?: string }) => (
  <div className={cn('flex min-w-0 flex-col', className)}>
    {team.map((id) => <span key={id} className='truncate'>{nameOf(id)}</span>)}
  </div>
);

/** Players of the given users, rated by the combined rating; users without player data get 1000. */
async function fetchRoster(users: { id: string; name: string }[]): Promise<RosterPlayer[]> {
  const players = await GamesRepository.fetchPlayersOfUsers(users.map((u) => u.id));
  return users
    .map((u) => {
      const p = players.find((x) => userIdOfPlayer(x) === u.id);
      return {
        id: p?.player ?? u.id,
        name: u.name,
        rating: p?.effective_rating_cached ?? 1000,
        gender: p?.gender ?? 'm',
        missing: !p,
        active: true,
        mustPlay: false,
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name));
}

function gamesToRounds(games: FullMatch[]): { created_at: string; teams: Match }[] {
  return games.map((g) => ({
    created_at: g.created_at,
    teams: [
      [g.a_player_1?.player ?? '', g.a_player_2?.player ?? ''],
      [g.b_player_1?.player ?? '', g.b_player_2?.player ?? ''],
    ],
  }));
}

function drawRound(roster: RosterPlayer[], s: Settings, history: Match[][], pinned: Match[]): { draw: Draw; pinned: Match[] } {
  const active = roster.filter((p) => p.active);
  const activeIds = new Set(active.map((p) => p.id));
  const keep = pinned.filter((m) => m.flat().every((id) => activeIds.has(id)));
  const lastRound = new Set((history.at(-1) ?? []).flat(2));
  const mustPlay = active
    .filter((p) => p.mustPlay || (s.satOutMustPlay && lastRound.size > 0 && !lastRound.has(p.id)))
    .map((p) => p.id);
  const draw = generateRound({
    players: active.map((p) => ({ id: p.id, rating: p.rating, gender: p.gender })),
    level: s.level,
    genderMode: s.genderRule ? s.genderMode : 'any',
    history,
    mustPlay,
    fixedTeams: s.fixedTeamsOn ? s.fixedTeams : [],
    pinned: keep,
  });
  return { draw, pinned: keep };
}
