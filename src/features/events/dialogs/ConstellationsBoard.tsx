import { ComponentType, ReactNode, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { captureException } from '@sentry/react';
import { Pin, Plus, Settings2, Shuffle, Trash2, TriangleAlert, UserPlus, Users, X } from 'lucide-react';
import { toast } from 'sonner';

import { DangerZone } from '@/components/DangerZone';
import { SegmentedControl, sideBar } from '@/components/list/ListParts';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from '@/components/ui/empty';
import { Item, ItemActions, ItemContent, ItemDescription, ItemTitle } from '@/components/ui/item';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Spinner } from '@/components/ui/spinner';
import { Switch } from '@/components/ui/switch';
import { useDialogs } from '@/contexts/DialogsProvider';
import { cn } from '@/lib/utils';
import { GamesRepository, userIdOfPlayer } from '@/repository/GamesRepository';
import { useStartLevelIndexes } from '@/tanstack/games';
import { FormSection, Stepper, ToggleRow } from './EventFormParts';
import { Draw, generateRound, historyStats, Level, Match, matchStats, pairKey, Team, validOpponents } from './constellationGenerator';
import { GuestSheet } from './GuestSheet';
import { DEFAULT_START_LEVEL, START_LEVELS, StartLevel } from './startLevels';

export type RosterPlayer = {
  /** Player id; for users without a player yet their user id, for typed-in guests a new id (the match RPC then creates the player). */
  id: string;
  name: string;
  rating: number;
  gender: string;
  /** No player data yet: the trainer picks a start level, which sets `rating`. */
  missing: boolean;
  level?: StartLevel;
  /** No app account: typed in or taken over from an earlier game. */
  guest?: boolean;
  active: boolean;
  mustPlay: boolean;
  /** Added to `rating` for drawing rounds only; saved matches and the index calculation never see it. */
  ratingOffset?: number;
};

type Settings = {
  level: Level;
  satOutMustPlay: boolean;
  genderRule: boolean;
  genderMode: 'mixed' | 'separate';
  fixedTeamsOn: boolean;
  fixedTeams: Team[];
  fixedOpponentsOn: boolean;
  fixedOpponents: Team[];
  courtLimitOn: boolean;
  maxCourts: number;
  unrated: boolean;
};

const DEFAULT_SETTINGS: Settings = {
  level: 'homogeneous',
  satOutMustPlay: true,
  genderRule: false,
  genderMode: 'mixed',
  fixedTeamsOn: false,
  fixedTeams: [],
  fixedOpponentsOn: false,
  fixedOpponents: [],
  courtLimitOn: false,
  maxCourts: 1,
  unrated: false,
};

const matchKey = (m: Match) => m.flat().join(',');
const firstName = (name: string) => name.split(' ')[0];

/** Longest name shown in full; longer ones become "first name + initial of the last name". */
const MAX_NAME_LENGTH = 16;

/** Name as the constellations show it: "Anna Meyer", but "Maximilian W." or "Lena v." when it is too long. */
export const displayName = (name: string) => {
  const trimmed = name.trim().replace(/\s+/g, ' ');
  if (trimmed.length <= MAX_NAME_LENGTH) return trimmed;
  const [first, ...last] = trimmed.split(' ');
  return last.length ? `${first} ${last.join(' ')[0]}.` : trimmed;
};

/** Index the draw works with: the real one plus the offset set for planning. */
export const planningRating = (p: RosterPlayer) => p.rating + (p.ratingOffset ?? 0);

/** Reads "+50", "-80" or "−80"; empty means no offset. Returns null for anything else. */
const parseOffset = (text: string): number | null => {
  const t = text.trim().replace('−', '-').replace(/^\+/, '');
  if (t === '') return 0;
  return /^-?\d{1,4}$/.test(t) ? Number(t) : null;
};
const formatOffset = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '');

type ConstellationsBoardProps = {
  roster: RosterPlayer[];
  onRosterChange: (roster: RosterPlayer[]) => void;
  /** Saved rounds, oldest first. */
  history: Match[][];
  /** Full names of players in saved rounds who may no longer be in the roster. */
  names?: Map<string, string>;
  savedRoundHint: (index: number) => string;
  /** Extra footer of a saved round, e.g. to publish it; `edit` reopens the given matches as the new round to draw. */
  savedRoundFooter?: (index: number, edit: (history: Match[][], matches: Match[], unrated: boolean) => void) => ReactNode;
  /** Shown below a saved round's matches, e.g. its settings while it can still be changed. */
  savedRoundContent?: (index: number) => ReactNode;
  /** Deletes a saved round's matches and returns all saved rounds afterwards, or null when nothing changed. */
  onDeleteRound?: (index: number) => Promise<Match[][] | null>;
  /** Saves the drawn round and returns all saved rounds afterwards; unrated matches don't count for the index. */
  onSaveRound: (matches: Match[], rated: boolean) => Promise<Match[][]>;
  /** Any player can be removed once switched off (guests always can). */
  freePlayers?: boolean;
  Body: ComponentType<{ children: ReactNode }>;
  Footer: ComponentType<{ children: ReactNode }>;
  /** Shown below the players while a new round is drawn. */
  children?: ReactNode;
};

/** The constellations tool: draws rounds of 2 vs 2 matches from the roster, used by the event dialog and the standalone page. */
export const ConstellationsBoard = ({
  roster,
  onRosterChange,
  history,
  names,
  savedRoundHint,
  savedRoundFooter,
  savedRoundContent,
  onSaveRound,
  onDeleteRound,
  freePlayers = false,
  Body,
  Footer,
  children,
}: ConstellationsBoardProps) => {
  const { t } = useTranslation();
  const dialogs = useDialogs();
  const levels = useStartLevelIndexes().data;

  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  // Drawn once on mount; every later change goes through redraw().
  const [draw, setDraw] = useState<Draw>(() => drawRound(roster, DEFAULT_SETTINGS, history, []).draw);
  const [pinned, setPinned] = useState<Match[]>([]);
  const [viewedRound, setViewedRound] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [editingOffset, setEditingOffset] = useState<{ id: string; text: string } | null>(null);

  const stats = useMemo(() => historyStats(history), [history]);
  const fullNameOf = (id: string) => roster.find((p) => p.id === id)?.name ?? names?.get(id) ?? '?';
  const nameOf = (id: string) => displayName(fullNameOf(id));
  const firstNameOf = (id: string) => firstName(fullNameOf(id));
  const ratingOf = (id: string) => {
    const p = roster.find((x) => x.id === id);
    return p ? planningRating(p) : 1000;
  };

  /** Draws a new round from the given state; pinned matches stay as long as their players still play. */
  const redraw = (next: { roster?: RosterPlayer[]; settings?: Settings; history?: Match[][]; pinned?: Match[] } = {}) => {
    const result = drawRound(next.roster ?? roster, next.settings ?? settings, next.history ?? history, next.pinned ?? pinned);
    setPinned(result.pinned);
    setDraw(result.draw);
  };

  const changeRoster = (next: RosterPlayer[], regenerate = true) => {
    onRosterChange(next);
    if (regenerate) redraw({ roster: next });
  };

  const patchSettings = (patch: Partial<Settings>) => {
    const next = { ...settings, ...patch };
    setSettings(next);
    redraw({ settings: next });
  };

  const patchPlayer = (id: string, patch: Partial<RosterPlayer>, regenerate = true) =>
    changeRoster(roster.map((p) => (p.id === id ? { ...p, ...patch } : p)), regenerate);

  // Players without an index start at the middle level until the trainer picks another one.
  useEffect(() => {
    if (!levels || !roster.some((p) => p.missing && !p.level)) return;
    changeRoster(roster.map((p) => (p.missing && !p.level ? { ...p, level: DEFAULT_START_LEVEL, rating: levels[DEFAULT_START_LEVEL] } : p)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [levels, roster]);

  /** Guests who already played and are not in the roster yet. */
  const fetchGuests = async () => {
    const guests = await GamesRepository.fetchGuestPlayers();
    return guests.map(guestToRoster).filter((g) => !roster.some((r) => r.id === g.id));
  };

  const addPlayers = async () => {
    try {
      const guests = await fetchGuests();
      const picked = await dialogs.selectMultipleUser(roster.map((p) => p.id), { guests: guests.map((g) => ({ id: g.id, name: g.name })) });
      if (!picked?.length) return;
      const pickedGuests = guests.filter((g) => picked.some((u) => u.id === g.id));
      const users = picked.filter((u) => !pickedGuests.some((g) => g.id === u.id));
      const added = (await fetchRoster(users.map((u) => ({ id: u.id, name: u.name ?? '' })))).filter(
        (p) => !roster.some((r) => r.id === p.id)
      );
      changeRoster([...roster, ...added, ...pickedGuests]);
    } catch (error) {
      captureException(error);
      toast.error(t('events.constellations.loadPlayersFailed'));
    }
  };

  const addGuest = async () => {
    if (!levels) return;
    try {
      const guest = await dialogs.open(GuestSheet, { guests: await fetchGuests(), levels });
      if (guest && !roster.some((p) => p.id === guest.id)) changeRoster([...roster, guest]);
    } catch (error) {
      captureException(error);
      toast.error(t('events.constellations.loadPlayersFailed'));
    }
  };

  /** Applies the typed offset and closes the field; an invalid entry keeps the old value. */
  const commitOffset = () => {
    if (!editingOffset) return;
    const value = parseOffset(editingOffset.text);
    const player = roster.find((p) => p.id === editingOffset.id);
    setEditingOffset(null);
    if (value === null || !player || value === (player.ratingOffset ?? 0)) return;
    patchPlayer(player.id, { ratingOffset: value || undefined });
  };

  const togglePin = (m: Match) => {
    const key = matchKey(m);
    setPinned((prev) => (prev.some((x) => matchKey(x) === key) ? prev.filter((x) => matchKey(x) !== key) : [...prev, m]));
  };

  const saveRound = async () => {
    if (!draw.matches.length) return;
    setSaving(true);
    try {
      const nextHistory = await onSaveRound(draw.matches, !settings.unrated);
      redraw({ history: nextHistory, pinned: [] });
      setViewedRound(null);
    } finally {
      setSaving(false);
    }
  };

  /** Opens matches in the editor again, pinned so the round stays as it was until it is changed. */
  const editRound = (nextHistory: Match[][], matches: Match[], unrated: boolean) => {
    const next = { ...settings, unrated };
    setSettings(next);
    redraw({ history: nextHistory, settings: next, pinned: matches });
    setViewedRound(null);
  };

  const deleteRound = async (index: number) => {
    setSaving(true);
    try {
      const nextHistory = await onDeleteRound?.(index);
      if (!nextHistory) return;
      redraw({ history: nextHistory, pinned: [] });
      setViewedRound(null);
    } finally {
      setSaving(false);
    }
  };

  const active = roster.filter((p) => p.active);
  const missing = roster.filter((p) => p.missing && !p.guest);
  const draftNumber = history.length + 1;
  const shown = viewedRound === null ? draw : { matches: history[viewedRound] ?? [], bench: [] };
  const isDraft = viewedRound === null;
  const fixedIds = new Set(settings.fixedTeams.flat());
  const opponentIds = new Set(settings.fixedOpponents.flat());
  const opponentKeys = new Set((settings.fixedOpponentsOn ? settings.fixedOpponents : []).map((t) => pairKey(...t)));
  const adjusted = roster.filter((p) => p.ratingOffset).length;

  return (
    <>
      <Body>
        <div className='mx-auto flex w-full max-w-3xl flex-col gap-3 p-3 pb-6'>
          <section className='grid grid-cols-3 gap-2 rounded-xl border bg-card p-3 text-center'>
            <Stat value={active.length} label={t('events.constellations.statPlayers')} />
            <Stat value={shown.matches.length} label={t('events.constellations.statMatches')} />
            <Stat value={shown.bench.length} label={t('events.constellations.statBench')} />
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
              <AlertDescription>{savedRoundHint(viewedRound)}</AlertDescription>
            </Alert>
          )}

          {shown.matches.length === 0 ? (
            <Empty className='rounded-xl border bg-card'>
              <EmptyHeader>
                <EmptyTitle>{t('events.constellations.notEnoughPlayers')}</EmptyTitle>
                <EmptyDescription>{t('events.constellations.notEnoughPlayersHint')}</EmptyDescription>
              </EmptyHeader>
            </Empty>
          ) : (
            <div className='flex flex-col gap-2' aria-label={t('events.constellations.matches')} role='list'>
              {shown.matches.map((m, i) => {
                const isPinned = isDraft && pinned.some((x) => matchKey(x) === matchKey(m));
                const { average, delta } = matchStats(m, ratingOf);
                const repeats = isDraft ? m.filter((team) => stats.partners.has(pairKey(...team))) : [];
                const opponents = isDraft ? m[0].flatMap((x) => m[1].filter((y) => opponentKeys.has(pairKey(x, y))).map((y): Team => [x, y])) : [];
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
                      {opponents.map((pair) => (
                        <Badge key={pairKey(...pair)} variant='info' className='truncate'>
                          {t('events.constellations.opponentBadge', { a: firstNameOf(pair[0]), b: firstNameOf(pair[1]) })}
                        </Badge>
                      ))}
                      {repeats.map((team) => (
                        <Badge key={pairKey(...team)} variant='warning' className='truncate'>
                          {t('events.constellations.againTogether', { names: team.map(firstNameOf).join(' + ') })}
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

          {isDraft && !!draw.bench.length && (
            <div className='flex flex-col gap-1.5'>
              <div className='flex items-center justify-between px-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground'>
                <span>{t('events.constellations.bench')}</span>
                <span>{draw.bench.length}</span>
              </div>
              <div className='flex flex-wrap items-center gap-1.5'>
                {draw.bench.map((id) => (
                  <Badge key={id} variant='secondary' className='h-7 px-3 text-sm'>{nameOf(id)}</Badge>
                ))}
                {settings.satOutMustPlay && <span className='text-xs text-muted-foreground'>{t('events.constellations.benchHint', { count: draw.bench.length })}</span>}
              </div>
            </div>
          )}

          {!isDraft && savedRoundContent?.(viewedRound)}

          {!isDraft && onDeleteRound && (
            <DangerZone
              description={t('events.constellations.deleteRoundHint')}
              actionLabel={t('events.constellations.deleteRound', { number: viewedRound + 1 })}
              icon={<Trash2 />}
              loading={saving}
              onAction={() => deleteRound(viewedRound)}
            />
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
                  id='constellations-court-limit'
                  title={t('events.constellations.courtLimit')}
                  description={t('events.constellations.courtLimitHint')}
                  checked={settings.courtLimitOn}
                  onCheckedChange={(courtLimitOn) =>
                    patchSettings({ courtLimitOn, maxCourts: courtLimitOn ? Math.max(1, draw.matches.length) : settings.maxCourts })
                  }
                >
                  <Stepper
                    label={t('events.constellations.courts')}
                    min={1}
                    value={settings.maxCourts}
                    onChange={(maxCourts) => patchSettings({ maxCourts })}
                  />
                </ToggleRow>
                <ToggleRow
                  id='constellations-unrated'
                  title={t('events.constellations.unrated')}
                  description={t('events.constellations.unratedHint')}
                  checked={settings.unrated}
                  // Only affects saving, so the drawn round stays.
                  onCheckedChange={(unrated) => setSettings({ ...settings, unrated })}
                />
                <ToggleRow
                  id='constellations-fixed-teams'
                  title={t('events.constellations.fixedTeams')}
                  description={t('events.constellations.fixedTeamsHint', { count: settings.fixedTeams.length })}
                  checked={settings.fixedTeamsOn}
                  onCheckedChange={(fixedTeamsOn) => patchSettings({ fixedTeamsOn })}
                >
                  <PairRule
                    pairs={settings.fixedTeams}
                    label={(pair) => pair.map(nameOf).join(' + ')}
                    removeLabel={(names) => t('events.constellations.removeTeam', { names })}
                    addLabel={t('events.constellations.addTeam')}
                    candidates={(other) =>
                      active.filter((p) => !fixedIds.has(p.id) && (!other || !settings.fixedOpponents.some((o) => pairKey(...o) === pairKey(p.id, other))))
                    }
                    onChange={(fixedTeams) => patchSettings({ fixedTeams })}
                  />
                </ToggleRow>
                <ToggleRow
                  id='constellations-fixed-opponents'
                  title={t('events.constellations.fixedOpponents')}
                  description={t('events.constellations.fixedOpponentsHint', { count: settings.fixedOpponents.length })}
                  checked={settings.fixedOpponentsOn}
                  onCheckedChange={(fixedOpponentsOn) => patchSettings({ fixedOpponentsOn })}
                >
                  <PairRule
                    pairs={settings.fixedOpponents}
                    label={(pair) => t('events.constellations.opponentPair', { a: nameOf(pair[0]), b: nameOf(pair[1]) })}
                    removeLabel={(names) => t('events.constellations.removeOpponents', { names })}
                    addLabel={t('events.constellations.addOpponents')}
                    candidates={(other) =>
                      active.filter(
                        (p) =>
                          !opponentIds.has(p.id) &&
                          (!other || validOpponents(settings.fixedTeams, [...settings.fixedOpponents, [other, p.id]]).length > settings.fixedOpponents.length)
                      )
                    }
                    onChange={(fixedOpponents) => patchSettings({ fixedOpponents })}
                  />
                </ToggleRow>
              </FormSection>

              <FormSection icon={Users} title={t('events.constellations.players', { active: active.length, total: roster.length })}>
                <div className='grid grid-cols-2 gap-2'>
                  <Button variant='outline' onClick={addPlayers}>
                    <Plus />
                    {t('events.constellations.addPlayer')}
                  </Button>
                  <Button variant='outline' onClick={addGuest} disabled={!levels}>
                    <UserPlus />
                    {t('events.constellations.addGuest')}
                  </Button>
                </div>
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
                          {!!p.ratingOffset && ` · ${t('events.constellations.ratingAdjusted')}`}
                        </ItemDescription>
                      </ItemContent>
                      <ItemActions className='gap-2'>
                        {p.missing ? (
                          <Select
                            value={p.level ?? DEFAULT_START_LEVEL}
                            disabled={!levels}
                            items={Object.fromEntries(START_LEVELS.map((l) => [l, t(`events.constellations.levels.${l}`)]))}
                            onValueChange={(level: StartLevel | null) => level && levels && patchPlayer(p.id, { level, rating: levels[level] })}
                          >
                            <SelectTrigger className='w-36' aria-label={t('events.constellations.levelFor', { name: p.name })}>
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              {START_LEVELS.map((l) => (
                                <SelectItem key={l} value={l}>
                                  {t(`events.constellations.levels.${l}`)}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        ) : (
                          <Button
                            variant='ghost'
                            className={cn('h-10 min-w-12 px-1.5 text-sm font-semibold tabular-nums', p.ratingOffset && 'text-primary')}
                            aria-label={t('events.constellations.adjustRating', { name: p.name })}
                            aria-expanded={editingOffset?.id === p.id}
                            onClick={() => setEditingOffset({ id: p.id, text: formatOffset(p.ratingOffset ?? 0) })}
                          >
                            {p.ratingOffset ? (
                              <>
                                <s className='font-normal text-muted-foreground'>{Math.round(p.rating)}</s>
                                {Math.round(planningRating(p))}
                              </>
                            ) : (
                              Math.round(p.rating)
                            )}
                          </Button>
                        )}
                        {(freePlayers || p.guest) && !p.active ? (
                          <Button
                            variant='ghost'
                            size='icon-lg'
                            aria-label={t('events.constellations.removePlayer', { name: p.name })}
                            onClick={() => changeRoster(roster.filter((x) => x.id !== p.id))}
                          >
                            <Trash2 />
                          </Button>
                        ) : (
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
                        )}
                        <Switch
                          checked={p.active}
                          aria-label={t('events.constellations.plays', { name: p.name })}
                          onCheckedChange={(val) => patchPlayer(p.id, { active: val, mustPlay: val && p.mustPlay })}
                        />
                      </ItemActions>
                      {editingOffset?.id === p.id && (
                        <div className='flex basis-full items-center gap-2'>
                          <label htmlFor={`rating-offset-${p.id}`} className='flex-1 text-xs text-muted-foreground'>
                            {t('events.constellations.ratingOffsetHint')}
                          </label>
                          <Input
                            id={`rating-offset-${p.id}`}
                            autoFocus
                            inputMode='text'
                            enterKeyHint='done'
                            placeholder='±0'
                            className='w-24 text-right font-semibold tabular-nums'
                            aria-label={t('events.constellations.ratingOffset', { name: p.name })}
                            aria-invalid={parseOffset(editingOffset.text) === null}
                            value={editingOffset.text}
                            onChange={(e) => setEditingOffset({ id: p.id, text: e.target.value })}
                            onBlur={commitOffset}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') commitOffset();
                              if (e.key === 'Escape') setEditingOffset(null);
                            }}
                          />
                          <Button
                            variant='outline'
                            size='icon-lg'
                            aria-label={t('events.constellations.resetRating', { name: p.name })}
                            // Keeps the field from committing on blur before the reset.
                            onMouseDown={(e) => e.preventDefault()}
                            onClick={() => {
                              setEditingOffset(null);
                              if (p.ratingOffset) patchPlayer(p.id, { ratingOffset: undefined });
                            }}
                          >
                            <X />
                          </Button>
                        </div>
                      )}
                    </Item>
                  ))}
                </div>
                {adjusted > 0 && <p className='text-xs text-primary'>{t('events.constellations.ratingsAdjusted', { count: adjusted })}</p>}
                <p className='text-xs text-muted-foreground'>
                  {t(freePlayers ? 'events.constellations.playersHintFree' : roster.some((p) => p.guest) ? 'events.constellations.playersHintGuests' : 'events.constellations.playersHint')}
                </p>
              </FormSection>
              {children}
            </>
          )}
        </div>
      </Body>
      {isDraft && (
        <Footer>
          <Button variant='outline' className='flex-1 md:flex-none' onClick={() => redraw()} disabled={saving || active.length < 4}>
            <Shuffle />
            {t('events.constellations.shuffle')}
          </Button>
          <Button className='flex-1 md:flex-none md:min-w-48' onClick={saveRound} disabled={saving || !draw.matches.length}>
            {saving && <Spinner />}
            {t('events.constellations.saveRound', { number: draftNumber })}
          </Button>
        </Footer>
      )}
      {!isDraft && savedRoundFooter?.(viewedRound, editRound)}
    </>
  );
};

const Stat = ({ value, label }: { value: number; label: string }) => (
  <div className='flex flex-col'>
    <span className='text-lg font-bold tabular-nums'>{value}</span>
    <span className='text-xs text-muted-foreground'>{label}</span>
  </div>
);

/** List of player pairs with a picker for a new one, used by fixed teams and fixed opponents. */
const PairRule = ({
  pairs,
  label,
  removeLabel,
  addLabel,
  candidates,
  onChange,
}: {
  pairs: Team[];
  label: (pair: Team) => string;
  removeLabel: (names: string) => string;
  addLabel: string;
  /** Players who can be picked, given the player picked in the other slot. */
  candidates: (other: string) => RosterPlayer[];
  onChange: (pairs: Team[]) => void;
}) => {
  const { t } = useTranslation();
  const [pick, setPick] = useState<[string, string]>(['', '']);
  return (
    <div className='flex flex-col gap-2'>
      {pairs.map((pair) => (
        <div key={pairKey(...pair)} className='flex items-center gap-2'>
          <span className='min-w-0 flex-1 truncate text-sm'>{label(pair)}</span>
          <Button
            variant='outline'
            size='icon-lg'
            aria-label={removeLabel(label(pair))}
            onClick={() => onChange(pairs.filter((x) => pairKey(...x) !== pairKey(...pair)))}
          >
            <Trash2 />
          </Button>
        </div>
      ))}
      <div className='flex items-center gap-2'>
        {[0, 1].map((slot) => {
          const options = candidates(pick[slot === 0 ? 1 : 0]).filter((p) => p.id !== pick[slot === 0 ? 1 : 0]);
          return (
            <Select
              key={slot}
              value={pick[slot] || null}
              items={Object.fromEntries(options.map((p) => [p.id, p.name]))}
              onValueChange={(v) => setPick((prev) => (slot === 0 ? [v as string, prev[1]] : [prev[0], v as string]))}
            >
              <SelectTrigger className='min-w-0 flex-1' aria-label={t('events.constellations.teamPlayer', { number: slot + 1 })}>
                <SelectValue placeholder={t('events.constellations.teamPlayer', { number: slot + 1 })} />
              </SelectTrigger>
              <SelectContent>
                {options.map((p) => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}
              </SelectContent>
            </Select>
          );
        })}
        <Button
          variant='outline'
          size='icon-lg'
          aria-label={addLabel}
          disabled={!pick[0] || !pick[1] || !candidates(pick[0]).some((p) => p.id === pick[1])}
          onClick={() => {
            onChange([...pairs, pick]);
            setPick(['', '']);
          }}
        >
          <Plus />
        </Button>
      </div>
    </div>
  );
};

const TeamNames = ({ team, nameOf, className }: { team: Team; nameOf: (id: string) => string; className?: string }) => (
  <div className={cn('flex min-w-0 flex-col', className)}>
    {team.map((id) => <span key={id} className='truncate'>{nameOf(id)}</span>)}
  </div>
);

/** Saves each match of a round without sets, for the players to enter their scores; returns what was saved and why the rest failed. */
export async function saveRoundMatches(
  matches: Match[],
  { roster, names, event, rated }: { roster: RosterPlayer[]; names: Map<string, string>; event?: string; rated: boolean }
): Promise<{ saved: Match[]; failed: string[] }> {
  const fullName = (id: string) => roster.find((p) => p.id === id)?.name ?? names.get(id) ?? '';
  const team = ([p1, p2]: Team) => ({
    name: `${firstName(fullName(p1))}/${firstName(fullName(p2))}`,
    player_1: p1,
    player_1_rating: roster.find((p) => p.id === p1)?.rating ?? 1000,
    player_2: p2,
    player_2_rating: roster.find((p) => p.id === p2)?.rating ?? 1000,
  });
  const saved: Match[] = [];
  const failed: string[] = [];
  for (const [a, b] of matches) {
    try {
      await GamesRepository.reportScores({
        sets: [],
        team_a: team(a),
        team_b: team(b),
        event,
        rated,
        is_public: true,
        player_names: Object.fromEntries([...a, ...b].map((id) => [id, fullName(id)])),
        // Only players the match creates take it over: new guests with the gender picked when adding them.
        player_genders: Object.fromEntries(
          roster.filter((p) => p.guest && p.missing && [...a, ...b].includes(p.id)).map((p) => [p.id, p.gender])
        ),
      });
      saved.push([a, b]);
    } catch (error) {
      captureException(error, { extra: { match: [a, b], eventId: event } });
      failed.push((error as Error).message);
    }
  }
  return { saved, failed };
}

/** A guest player (no app account) who already played, with their real index. */
export const guestToRoster = (g: { player: string; display_name: string | null; effective_rating_cached: number | null; gender: string | null }): RosterPlayer => ({
  id: g.player,
  name: g.display_name ?? '',
  rating: g.effective_rating_cached ?? 1000,
  gender: g.gender ?? 'm',
  missing: false,
  guest: true,
  active: true,
  mustPlay: false,
});

/** Players of the given users, rated by the combined rating; users without player data get 1000 until a start level is picked. */
export async function fetchRoster(users: { id: string; name: string }[]): Promise<RosterPlayer[]> {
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

function drawRound(roster: RosterPlayer[], s: Settings, history: Match[][], pinned: Match[]): { draw: Draw; pinned: Match[] } {
  const active = roster.filter((p) => p.active);
  const activeIds = new Set(active.map((p) => p.id));
  const maxCourts = s.courtLimitOn ? s.maxCourts : undefined;
  const keep = pinned.filter((m) => m.flat().every((id) => activeIds.has(id))).slice(0, maxCourts);
  const lastRound = new Set((history.at(-1) ?? []).flat(2));
  const mustPlay = active
    .filter((p) => p.mustPlay || (s.satOutMustPlay && lastRound.size > 0 && !lastRound.has(p.id)))
    .map((p) => p.id);
  const draw = generateRound({
    players: active.map((p) => ({ id: p.id, rating: planningRating(p), gender: p.gender })),
    level: s.level,
    genderMode: s.genderRule ? s.genderMode : 'any',
    history,
    mustPlay,
    fixedTeams: s.fixedTeamsOn ? s.fixedTeams : [],
    fixedOpponents: s.fixedOpponentsOn ? s.fixedOpponents : [],
    pinned: keep,
    maxCourts,
  });
  return { draw, pinned: keep };
}
