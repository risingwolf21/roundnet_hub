import type { DialogProps } from '@/contexts/DialogsProvider';
import { useGrants } from '@/features/auth/GrantsContext';
import { useCanSeeRanking } from '@/features/games/rankingAccess';
import { useIsOffline } from '@/hooks/useIsOffline';
import { useUserTrophies } from '@/tanstack/challenge';
import { usePlayerMatches, usePlayerRankingEntry } from '@/tanstack/games';
import { useProfile } from '@/tanstack/user';
import { EyeOff, WifiOff } from 'lucide-react';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { PlayerzoneSection } from './profileDialog/PlayerzoneSection';
import { ProfileHeader } from './profileDialog/ProfileHeader';
import { SectionError, StatTile, StatTilesSkeleton } from './profileDialog/ProfileParts';
import { RankingTiles } from './profileDialog/RankingTiles';
import { type SharedRecord, sharedRecord } from './profileDialog/sharedRecord';
import { TrophySection } from './profileDialog/TrophySection';
import { Alert, AlertDescription } from './ui/alert';
import { Dialog, DialogBody, DialogContent, DialogHeader, DialogTitle } from './ui/dialog';

type ProfilePayload = {
  userId: string;
};

/** The profile of any user: picture, ranking, your record with them, Playerzone data and trophies. */
export const ProfileDialog = ({ payload: { userId }, onClose }: DialogProps<ProfilePayload, null>) => {
  const { t } = useTranslation();
  const isOffline = useIsOffline();
  const { user: currentUser } = useGrants();
  const isSelf = currentUser.id === userId;

  const { data: profile, isLoading, isError } = useProfile(userId);
  const player = profile?.player;
  const displayName = profile?.displayName ?? '';
  // Ranks follow the ranking rule (games.can_see_ranking).
  const { data: ranking, isLoading: rankingLoading } = usePlayerRankingEntry(userId, useCanSeeRanking());
  const trophies = useUserTrophies(userId);
  const record = useRecordWith(player?.player ?? '');

  // The index is private when the player hides it; they still see their own.
  const indexHidden = !isSelf && !!player?.hide_rating;
  const hasStats = !!ranking || !!player?.matches_played || (isSelf && !!record);
  const isEmpty = !isLoading && !isError && !hasStats && !record && !trophies.isLoading && !trophies.data?.length;

  return (
    <Dialog open onOpenChange={(isOpen) => !isOpen && onClose(null)}>
      <DialogContent variant="fullscreen">
        <DialogHeader variant="appbar">
          <DialogTitle className="flex-1">{t('profile.title')}</DialogTitle>
        </DialogHeader>
        <DialogBody className="gap-3 bg-muted/30 p-3 pb-safe-bottom">
          {isOffline && (
            <Alert variant="warning">
              <WifiOff />
              <AlertDescription>{t('profile.offline')}</AlertDescription>
            </Alert>
          )}

          <ProfileHeader
            profile={profile}
            isLoading={isLoading}
            isSelf={isSelf}
            showPro={!!player?.pro_status && !indexHidden}
          />
          {isError && <SectionError label={t('profile.dialog.playerData')} />}

          {(isLoading || rankingLoading) && <StatTilesSkeleton />}
          {!isLoading && !rankingLoading && hasStats && (
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {ranking && <RankingTiles entry={ranking} />}
              {!!player?.matches_played && (
                <StatTile label={t('profile.dialog.matchesPlayed')} value={player.matches_played.toFixed()} />
              )}
              {isSelf && record && <StatTile label={t('profile.dialog.winRate')} value={`${record.rate}%`} />}
            </div>
          )}

          {indexHidden && (
            <Alert variant="info">
              <EyeOff />
              <AlertDescription>{t('profile.dialog.indexHidden', { name: displayName })}</AlertDescription>
            </Alert>
          )}
          {!isSelf && record && <RecordCard record={record} displayName={displayName} />}
          {!isLoading && !isError && (
            <PlayerzoneSection
              rgId={player?.rg_id}
              rgIndex={indexHidden ? null : player?.rg_index}
              isPro={!!player?.pro_status}
            />
          )}
          <TrophySection trophies={trophies} />

          {isEmpty && (
            <p className="py-4 text-center text-sm text-muted-foreground">
              {t('profile.dialog.noData', { name: displayName })}
            </p>
          )}
        </DialogBody>
      </DialogContent>
    </Dialog>
  );
};

/** The signed-in user's results in the matches of another player; for the own profile in all matches. */
const useRecordWith = (playerId: string) => {
  const { user } = useGrants();
  const { data: ownProfile } = useProfile(user.id);
  const ownPlayerId = ownProfile?.player?.player;
  const { data: matches } = usePlayerMatches(playerId);
  return useMemo(() => (ownPlayerId && matches ? sharedRecord(ownPlayerId, matches) : null), [ownPlayerId, matches]);
};

const RecordCard = ({ record, displayName }: { record: SharedRecord; displayName: string }) => {
  const { t } = useTranslation();
  return (
    <div className="rounded-xl border bg-card p-4">
      <div className="text-sm font-semibold">{t('profile.dialog.recordTitle', { name: displayName })}</div>
      <div className="text-xs text-muted-foreground">
        {t('profile.dialog.recordDescription', { count: record.total })}
      </div>
      <div className="mt-3 grid grid-cols-3 gap-2">
        <StatTile label={t('profile.dialog.wins')} value={record.wins} />
        <StatTile label={t('profile.dialog.draws')} value={record.draws} />
        <StatTile label={t('profile.dialog.losses')} value={record.losses} />
      </div>
    </div>
  );
};
