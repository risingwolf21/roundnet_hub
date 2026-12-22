import { DangerZone } from '@/components/DangerZone';
import { SegmentedControl } from '@/components/list/ListParts';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import { Shuffle, Trash2 } from 'lucide-react';
import { ComponentType, ReactNode, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { DEFAULT_SETTINGS, drawRound, RoundInput, Settings } from './constellations/drawSettings';
import { PLAYERS_PER_MATCH } from './constellations/generateRound';
import { matchKey, MatchList } from './constellations/MatchList';
import { PlayersSection } from './constellations/PlayersSection';
import { displayName, RosterPlayer } from './constellations/roster';
import { historyStats, pairKey } from './constellations/rounds';
import { RulesSection } from './constellations/RulesSection';
import { Draw, Level, Match } from './constellations/types';

type ConstellationsBoardProps = {
  roster: RosterPlayer[];
  onRosterChange: (roster: RosterPlayer[]) => void;
  /** Saved rounds, oldest first. */
  history: Match[][];
  /** Full names of players in saved rounds who may no longer be in the roster. */
  names?: Map<string, string>;
  savedRoundHint: (index: number) => string;
  /** Extra footer of a saved round, e.g. to publish it; `edit` reopens the given matches as the new round to draw. */
  savedRoundFooter?: (
    index: number,
    edit: (history: Match[][], matches: Match[], unrated: boolean) => void
  ) => ReactNode;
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

/**
 * The constellations tool: draws rounds of 2 vs 2 matches from the roster, used by the event dialog and the
 * standalone page. It shows either the new round, which is drawn again after every change, or a saved one.
 *
 * The parts are in constellations/: generateRound.ts draws, drawSettings.ts holds the rules a trainer can set,
 * and MatchList, RulesSection and PlayersSection show them.
 */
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
  const { settings, setSettings, draw, pinned, redraw, togglePin } = useDraw(roster, history);
  /** Index of the saved round on screen; null shows the new one. */
  const [viewedRound, setViewedRound] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);

  const stats = useMemo(() => historyStats(history), [history]);
  const activePlayers = roster.filter((player) => player.active);
  const shownRound: Draw = viewedRound === null ? draw : { matches: history[viewedRound] ?? [], bench: [] };

  const fullNameOf = (id: string) => roster.find((player) => player.id === id)?.name ?? names?.get(id) ?? '?';
  const nameOf = (id: string) => displayName(fullNameOf(id));
  const ratingOf = (id: string) => roster.find((player) => player.id === id)?.rating ?? 1000;

  const changeRoster = (newRoster: RosterPlayer[]) => {
    onRosterChange(newRoster);
    redraw({ roster: newRoster });
  };

  const changeSettings = (changes: Partial<Settings>) => {
    const newSettings = { ...settings, ...changes };
    setSettings(newSettings);
    // "Unrated" only affects saving, so the drawn round stays.
    if (!('unrated' in changes)) redraw({ settings: newSettings });
  };

  /** Runs a change of the saved rounds and then draws a new round after them; null means nothing changed. */
  const changeHistory = async (change: () => Promise<Match[][] | null | undefined>) => {
    setSaving(true);
    try {
      const newHistory = await change();
      if (!newHistory) return;
      redraw({ history: newHistory, pinned: [] });
      setViewedRound(null);
    } finally {
      setSaving(false);
    }
  };

  /** Opens matches in the editor again, pinned so the round stays as it was until it is changed. */
  const editRound = (newHistory: Match[][], matches: Match[], unrated: boolean) => {
    const newSettings = { ...settings, unrated };
    setSettings(newSettings);
    redraw({ history: newHistory, settings: newSettings, pinned: matches });
    setViewedRound(null);
  };

  const newRound = (
    <>
      <LevelPicker level={settings.level} onChange={(level) => changeSettings({ level })} />
      <MatchList
        matches={draw.matches}
        fullNameOf={fullNameOf}
        ratingOf={ratingOf}
        draft={{
          isPinned: (match) => pinned.some((other) => matchKey(other) === matchKey(match)),
          onTogglePin: togglePin,
          playedTogether: (team) => stats.partners.has(pairKey(...team)),
        }}
      />
      {draw.bench.length > 0 && <Bench playerIds={draw.bench} nameOf={nameOf} mustPlayNext={settings.satOutMustPlay} />}
      <RulesSection
        settings={settings}
        onChange={changeSettings}
        activePlayers={activePlayers}
        drawnMatchCount={draw.matches.length}
        nameOf={nameOf}
      />
      <PlayersSection roster={roster} onChange={changeRoster} gamesToday={stats.games} freePlayers={freePlayers} />
      {children}
    </>
  );

  const savedRound = (index: number) => (
    <>
      <Alert variant="info">
        <AlertDescription>{savedRoundHint(index)}</AlertDescription>
      </Alert>
      <MatchList matches={shownRound.matches} fullNameOf={fullNameOf} ratingOf={ratingOf} />
      {savedRoundContent?.(index)}
      {onDeleteRound && (
        <DangerZone
          description={t('events.constellations.deleteRoundHint')}
          actionLabel={t('events.constellations.deleteRound', { number: index + 1 })}
          icon={<Trash2 />}
          loading={saving}
          onAction={() => changeHistory(() => onDeleteRound(index))}
        />
      )}
    </>
  );

  return (
    <>
      <Body>
        <div className="mx-auto flex w-full max-w-3xl flex-col gap-3 p-3 pb-6">
          <section className="grid grid-cols-3 gap-2 rounded-xl border bg-card p-3 text-center">
            <Stat value={activePlayers.length} label={t('events.constellations.statPlayers')} />
            <Stat value={shownRound.matches.length} label={t('events.constellations.statMatches')} />
            <Stat value={shownRound.bench.length} label={t('events.constellations.statBench')} />
          </section>
          {history.length > 0 && (
            <RoundTabs savedCount={history.length} viewedRound={viewedRound} onChange={setViewedRound} />
          )}
          {viewedRound === null ? newRound : savedRound(viewedRound)}
        </div>
      </Body>
      {viewedRound === null ? (
        <Footer>
          <Button
            variant="outline"
            className="flex-1 md:flex-none"
            onClick={() => redraw()}
            disabled={saving || activePlayers.length < PLAYERS_PER_MATCH}
          >
            <Shuffle />
            {t('events.constellations.shuffle')}
          </Button>
          <Button
            className="flex-1 md:flex-none md:min-w-48"
            onClick={() => changeHistory(() => onSaveRound(draw.matches, !settings.unrated))}
            disabled={saving || draw.matches.length === 0}
          >
            {saving && <Spinner />}
            {t('events.constellations.saveRound', { number: history.length + 1 })}
          </Button>
        </Footer>
      ) : (
        savedRoundFooter?.(viewedRound, editRound)
      )}
    </>
  );
};

/** The new round and the rules it is drawn with. Drawn once at the start; every later change goes through redraw(). */
const useDraw = (roster: RosterPlayer[], history: Match[][]) => {
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [draw, setDraw] = useState<Draw>(
    () => drawRound({ roster, settings: DEFAULT_SETTINGS, history, pinned: [] }).draw
  );
  const [pinned, setPinned] = useState<Match[]>([]);

  /** `changed`: whatever was changed in the same moment and is not in the state yet. */
  const redraw = (changed: Partial<RoundInput> = {}) => {
    const result = drawRound({ roster, settings, history, pinned, ...changed });
    setPinned(result.pinned);
    setDraw(result.draw);
  };

  const togglePin = (match: Match) =>
    setPinned((previous) => {
      const others = previous.filter((other) => matchKey(other) !== matchKey(match));
      return others.length < previous.length ? others : [...previous, match];
    });

  return { settings, setSettings, draw, pinned, redraw, togglePin };
};

const Stat = ({ value, label }: { value: number; label: string }) => (
  <div className="flex flex-col">
    <span className="text-lg font-bold tabular-nums">{value}</span>
    <span className="text-xs text-muted-foreground">{label}</span>
  </div>
);

/** One tab per saved round, and the new one at the end. */
const RoundTabs = ({
  savedCount,
  viewedRound,
  onChange,
}: {
  savedCount: number;
  viewedRound: number | null;
  onChange: (round: number | null) => void;
}) => {
  const { t } = useTranslation();
  const savedRounds = Array.from({ length: savedCount }, (_, index) => ({
    value: String(index),
    label: t('events.constellations.savedRound', { number: index + 1 }),
  }));

  return (
    <SegmentedControl
      ariaLabel={t('events.constellations.rounds')}
      value={viewedRound === null ? 'draft' : String(viewedRound)}
      onChange={(value) => onChange(value === 'draft' ? null : Number(value))}
      options={[
        ...savedRounds,
        { value: 'draft', label: t('events.constellations.round', { number: savedCount + 1 }) },
      ]}
    />
  );
};

const LevelPicker = ({ level, onChange }: { level: Level; onChange: (level: Level) => void }) => {
  const { t } = useTranslation();
  return (
    <div className="flex flex-col gap-1.5">
      <SegmentedControl<Level>
        ariaLabel={t('events.constellations.level')}
        value={level}
        onChange={onChange}
        options={[
          { value: 'homogeneous', label: t('events.constellations.homogeneous') },
          { value: 'mixed', label: t('events.constellations.mixed') },
        ]}
      />
      <p className="px-1 text-xs text-muted-foreground">
        {level === 'homogeneous' ? t('events.constellations.homogeneousHint') : t('events.constellations.mixedHint')}
      </p>
    </div>
  );
};

/** Who sits out this round. */
const Bench = ({
  playerIds,
  nameOf,
  mustPlayNext,
}: {
  playerIds: string[];
  nameOf: (id: string) => string;
  mustPlayNext: boolean;
}) => {
  const { t } = useTranslation();
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between px-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        <span>{t('events.constellations.bench')}</span>
        <span>{playerIds.length}</span>
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        {playerIds.map((id) => (
          <Badge key={id} variant="secondary" className="h-7 px-3 text-sm">
            {nameOf(id)}
          </Badge>
        ))}
        {mustPlayNext && (
          <span className="text-xs text-muted-foreground">
            {t('events.constellations.benchHint', { count: playerIds.length })}
          </span>
        )}
      </div>
    </div>
  );
};
