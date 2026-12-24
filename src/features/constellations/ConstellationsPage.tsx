import { ReactNode, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pencil, RotateCcw, Send, Settings2 } from 'lucide-react';
import { captureException } from '@sentry/react';
import { toast } from 'sonner';

import { DangerZone } from '@/components/DangerZone';
import { AppBar } from '@/components/ui/appbar';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import { useDialogs } from '@/contexts/DialogsProvider';
import { RosterPlayer } from '@/features/events/dialogs/constellations/roster';
import { saveRoundMatches } from '@/features/events/dialogs/constellations/saveRoundMatches';
import { Match } from '@/features/events/dialogs/constellations/types';
import { ConstellationsBoard } from '@/features/events/dialogs/ConstellationsBoard';
import { FormSection, ToggleRow } from '@/features/events/dialogs/EventFormParts';
import { GamesRepository } from '@/repository/GamesRepository';
import { useGrants } from '../auth/GrantsContext';

/** A saved round; its matches are only created in the database once it is published. */
type Round = { matches: Match[]; rated: boolean; published: boolean };
/** Players, saved rounds and the names of everyone who played, kept on this device. */
type Session = { roster: RosterPlayer[]; rounds: Round[]; names: Record<string, string> };

const STORAGE_KEY = 'constellations.session';
const EMPTY: Session = { roster: [], rounds: [], names: {} };

const loadSession = (): Session => {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (!stored) return EMPTY;
    const session = { ...EMPTY, ...JSON.parse(stored) };
    // Rounds stored before publishing was a separate step were saved as matches right away.
    const rounds = session.rounds.map((round: Round | Match[]) =>
      Array.isArray(round) ? { matches: round, rated: true, published: true } : round
    );
    return { ...session, rounds };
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

const Body = ({ children }: { children: ReactNode }) => (
  <main className="flex-1 size-full bg-muted/30">{children}</main>
);
const Footer = ({ children }: { children: ReactNode }) => (
  <div
    // Sticks to the bottom of #page-scroll, whose bottom padding already keeps it above the phone tab bar (which covers the home indicator).
    className="sticky bottom-0 z-30 border-t bg-background/95 px-4 pt-3 backdrop-blur"
    style={{ paddingBottom: 'calc(0.75rem + max(0px, env(safe-area-inset-bottom) - var(--tab-bar, 0px)))' }}
  >
    <div className="mx-auto flex max-w-3xl gap-2 md:justify-end">{children}</div>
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
  const [publishing, setPublishing] = useState(false);

  const update = (next: Session) => {
    setSession(next);
    storeSession(next);
  };

  const changeRoster = (roster: RosterPlayer[]) =>
    update({
      ...session,
      roster,
      names: { ...session.names, ...Object.fromEntries(roster.map((player) => [player.id, player.name])) },
    });

  const names = new Map(Object.entries(session.names));

  const history = session.rounds.map((round) => round.matches);

  /** Keeps the round on this device; its matches are created when it is published. */
  const saveRound = async (matches: Match[], rated: boolean) => {
    const rounds = [...session.rounds, { matches, rated, published: false }];
    update({ ...session, rounds });
    toast.success(t('events.constellations.roundSaved', { number: rounds.length }));
    return rounds.map((round) => round.matches);
  };

  /** Creates the round's matches without scores after confirming; the players enter them afterwards. */
  const publishRound = async (index: number) => {
    const round = session.rounds[index];
    const number = index + 1;
    const confirmed = await dialogs.confirm(t('constellations.publishTitle', { number }), {
      message:
        t('constellations.publishDescription', { count: round.matches.length }) +
        ' ' +
        t(round.rated ? 'constellations.publishRated' : 'constellations.publishUnrated'),
      okText: t('constellations.publish'),
    });
    if (!confirmed) return;
    setPublishing(true);
    const { saved, failed } = await saveRoundMatches(round.matches, {
      roster: session.roster,
      names,
      rated: round.rated,
    });
    setPublishing(false);
    if (failed.length) toast.error(t('events.constellations.saveFailed', { count: failed.length, message: failed[0] }));
    if (!saved.length) return;
    // Matches that failed are dropped from the round, like before when saving created them right away.
    update({
      ...session,
      rounds: session.rounds.map((round, position) =>
        position === index ? { ...round, matches: saved, published: true } : round
      ),
    });
    if (!failed.length) toast.success(t('constellations.published', { number }));
  };

  const deleteRound = async (index: number) => {
    const number = index + 1;
    const { published } = session.rounds[index];
    const confirmed = await dialogs.confirm(t('constellations.deleteRoundTitle', { number }), {
      message: published ? t('events.constellations.deleteRoundHint') : t('constellations.deleteDraftRoundHint'),
      okText: t('common.delete'),
    });
    if (!confirmed || !user) return null;
    try {
      const kept = published
        ? await GamesRepository.deleteConstellationRound(user.id, session.rounds[index].matches)
        : [];
      const rounds = kept.length
        ? session.rounds.map((round, position) => (position === index ? { ...round, matches: kept } : round))
        : session.rounds.filter((_, position) => position !== index);
      update({ ...session, rounds });
      if (kept.length) toast.warning(t('constellations.roundPartlyDeleted', { count: kept.length }));
      else toast.success(t('constellations.roundDeleted', { number }));
      return rounds.map((round) => round.matches);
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
    setBoardKey((previous) => previous + 1);
  };

  return (
    // Fills the screen so the footer stays at the bottom when the content is short.
    <div className="flex flex-1 flex-col">
      <AppBar className="!border-b !shadow-sm" title={t('events.constellations.title')} user={user} />
      <ConstellationsBoard
        key={boardKey}
        roster={session.roster}
        onRosterChange={changeRoster}
        history={history}
        names={names}
        savedRoundHint={(roundIndex) =>
          t(session.rounds[roundIndex]?.published ? 'constellations.savedRoundHint' : 'constellations.draftRoundHint')
        }
        savedRoundContent={(roundIndex) =>
          !session.rounds[roundIndex]?.published && (
            <FormSection icon={Settings2} title={t('events.constellations.rules')}>
              <ToggleRow
                id="constellations-round-unrated"
                title={t('events.constellations.unrated')}
                description={t('events.constellations.unratedHint')}
                checked={!session.rounds[roundIndex].rated}
                onCheckedChange={(unrated) =>
                  update({
                    ...session,
                    rounds: session.rounds.map((round, index) =>
                      index === roundIndex ? { ...round, rated: !unrated } : round
                    ),
                  })
                }
              />
            </FormSection>
          )
        }
        savedRoundFooter={(roundIndex, edit) =>
          !session.rounds[roundIndex]?.published && (
            <Footer>
              {roundIndex === session.rounds.length - 1 && (
                <Button
                  variant="outline"
                  className="flex-1 md:flex-none"
                  disabled={publishing}
                  onClick={() => {
                    // Back into the editor: the round is saved again from there.
                    const rounds = session.rounds.slice(0, -1);
                    update({ ...session, rounds });
                    edit(
                      rounds.map((round) => round.matches),
                      session.rounds[roundIndex].matches,
                      !session.rounds[roundIndex].rated
                    );
                  }}
                >
                  <Pencil />
                  {t('constellations.editRound')}
                </Button>
              )}
              <Button
                className="flex-1 md:flex-none md:min-w-48"
                onClick={() => publishRound(roundIndex)}
                disabled={publishing}
              >
                {publishing ? <Spinner /> : <Send />}
                {t('constellations.publishRound', { number: roundIndex + 1 })}
              </Button>
            </Footer>
          )
        }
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
