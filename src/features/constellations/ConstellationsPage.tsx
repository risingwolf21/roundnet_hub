import { ReactNode, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { RotateCcw } from 'lucide-react';
import { captureException } from '@sentry/react';
import { toast } from 'sonner';

import { DangerZone } from '@/components/DangerZone';
import { AppBar } from '@/components/ui/appbar';
import { useDialogs } from '@/contexts/DialogsProvider';
import { ConstellationsBoard, RosterPlayer, saveRoundMatches } from '@/features/events/dialogs/ConstellationsBoard';
import { Match } from '@/features/events/dialogs/constellationGenerator';
import { GamesRepository } from '@/repository/GamesRepository';
import { useGrants } from '../auth/GrantsContext';

/** Players, saved rounds (their matches are in the database) and the names of everyone who played, kept on this device. */
type Session = { roster: RosterPlayer[]; rounds: Match[][]; names: Record<string, string> };

const STORAGE_KEY = 'constellations.session';
const EMPTY: Session = { roster: [], rounds: [], names: {} };

const loadSession = (): Session => {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    return stored ? { ...EMPTY, ...JSON.parse(stored) } : EMPTY;
  } catch {
    return EMPTY;
  }
};

const storeSession = (session: Session) => {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
  } catch {
    // Private mode or full storage: the page still works, it just forgets on reload.
  }
};

const Body = ({ children }: { children: ReactNode }) => <main className='flex-1 size-full bg-muted/30'>{children}</main>;
const Footer = ({ children }: { children: ReactNode }) => (
  <div
    // Sticks to the bottom of the content column, above the phone tab bar (which already covers the home indicator).
    className='sticky z-30 border-t bg-background/95 px-4 pt-3 backdrop-blur'
    style={{ bottom: 'var(--tab-bar, 0px)', paddingBottom: 'calc(0.75rem + max(0px, env(safe-area-inset-bottom) - var(--tab-bar, 0px)))' }}
  >
    <div className='mx-auto flex max-w-3xl gap-2 md:justify-end'>{children}</div>
  </div>
);

/** The constellations tool outside of a training: players are picked or typed in, each saved round creates matches for the players to score. */
const ConstellationsPage = () => {
  const { t } = useTranslation();
  const { user } = useGrants();
  const dialogs = useDialogs();
  const [session, setSession] = useState(loadSession);
  // A new key starts the board over after a reset.
  const [boardKey, setBoardKey] = useState(0);

  const update = (next: Session) => {
    setSession(next);
    storeSession(next);
  };

  const changeRoster = (roster: RosterPlayer[]) =>
    update({ ...session, roster, names: { ...session.names, ...Object.fromEntries(roster.map((p) => [p.id, p.name])) } });

  const names = new Map(Object.entries(session.names));

  /** Saves the round as matches without scores; the players enter them afterwards. */
  const saveRound = async (matches: Match[], rated: boolean) => {
    const { saved, failed } = await saveRoundMatches(matches, { roster: session.roster, names, rated });
    if (failed.length) toast.error(t('events.constellations.saveFailed', { count: failed.length, message: failed[0] }));
    if (!saved.length) return session.rounds;
    const rounds = [...session.rounds, saved];
    update({ ...session, rounds });
    if (!failed.length) toast.success(t('events.constellations.roundSaved', { number: rounds.length }));
    return rounds;
  };

  const deleteRound = async (index: number) => {
    const number = index + 1;
    const confirmed = await dialogs.confirm(t('constellations.deleteRoundTitle', { number }), {
      message: t('events.constellations.deleteRoundHint'),
      okText: t('common.delete'),
    });
    if (!confirmed || !user) return null;
    try {
      const kept = await GamesRepository.deleteConstellationRound(user.id, session.rounds[index]);
      const rounds = kept.length
        ? session.rounds.map((round, i) => (i === index ? kept : round))
        : session.rounds.filter((_, i) => i !== index);
      update({ ...session, rounds });
      if (kept.length) toast.warning(t('constellations.roundPartlyDeleted', { count: kept.length }));
      else toast.success(t('constellations.roundDeleted', { number }));
      return rounds;
    } catch (error) {
      captureException(error);
      toast.error(t('constellations.deleteRoundFailed'));
      return null;
    }
  };

  const reset = async () => {
    const confirmed = await dialogs.confirm(t('constellations.resetTitle'), {
      message: t('constellations.resetDescription'),
      okText: t('constellations.reset'),
    });
    if (!confirmed) return;
    update(EMPTY);
    setBoardKey((k) => k + 1);
  };

  return (
    <div>
      <AppBar className='!border-b !shadow-sm' title={t('events.constellations.title')} user={user} />
      <ConstellationsBoard
        key={boardKey}
        roster={session.roster}
        onRosterChange={changeRoster}
        history={session.rounds}
        names={names}
        savedRoundHint={t('constellations.savedRoundHint')}
        onSaveRound={saveRound}
        onDeleteRound={deleteRound}
        freePlayers
        Body={Body}
        Footer={Footer}
      >
        {(session.roster.length > 0 || session.rounds.length > 0) && (
          <DangerZone
            description={t('constellations.resetDescription')}
            actionLabel={t('constellations.reset')}
            icon={<RotateCcw />}
            onAction={reset}
          />
        )}
      </ConstellationsBoard>
    </div>
  );
};

export default ConstellationsPage;
