import { Field, FieldContent, FieldDescription, FieldLabel } from '@/components/ui/field';
import { Switch } from '@/components/ui/switch';
import { useCanSeeRanking } from '@/features/games/rankingAccess';
import { StartLevelSelect } from '@/features/games/StartLevelSelect';
import type { StartLevel } from '@/lib/startLevels';
import { errorReason } from '@/lib/userError';
import { useUpdateIndexHidden, useUpdatePlayer } from '@/tanstack/player_data';
import type { GamesTableUpdate, UserWithGroups } from '@/types/supabaseTypes';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { OptionSelect } from './OptionSelect';

/** How the player is ranked. Every setting here is saved right away. */
export const RankingSettings = ({ user, player }: { user: UserWithGroups; player: PlayerPublic }) => {
  const { t } = useTranslation();
  // The ranking category only matters to people who see the ranking (games.can_see_ranking).
  const canSeeRanking = useCanSeeRanking();
  const updateHideRating = useUpdateIndexHidden(user);
  const updatePlayer = useUpdatePlayer(user);

  const save = (updates: GamesTableUpdate<'players'>) =>
    updatePlayer.mutate(
      { updates },
      {
        onError: (error) => toast.error(t('profile.playerzone.updateError', { error: errorReason(error) })),
        onSuccess: () => toast.success(t('profile.playerzone.updateSuccess')),
      }
    );

  // After RG's 18-month reset the last RG index still counts, so a start level would do nothing.
  const hasRgIndex = (player.rg_index || player.last_rg_index || 0) > 0;

  return (
    <div className="space-y-6">
      {player.rg_index !== null && player.rg_index > 0 && (
        <SettingRow id="rg-index" label={player.rg_index} description={t('profile.playerzone.rgIndex')} />
      )}
      {canSeeRanking && (
        <SettingRow
          id="ranking-category"
          label={t('profile.playerzone.rankingCategory')}
          description={t('profile.playerzone.rankingCategoryDescription')}
        >
          <OptionSelect
            id="ranking-category"
            className="w-36 shrink-0"
            options={[
              { label: t('games.ranking.open'), value: 'open' },
              { label: t('games.ranking.women'), value: 'women' },
            ]}
            value={player.ranking_category ?? 'open'}
            onChange={(category) => category !== player.ranking_category && save({ ranking_category: category })}
          />
        </SettingRow>
      )}
      {!hasRgIndex && (
        <SettingRow
          id="start-level"
          label={t('profile.playerzone.startLevel')}
          description={t('profile.playerzone.startLevelDescription')}
        >
          <StartLevelSelect
            id="start-level"
            className="w-36 shrink-0"
            value={player.start_level as StartLevel | null}
            onChange={(level) => save({ start_level: level })}
          />
        </SettingRow>
      )}
      <SettingRow
        id="switch-hide-rating"
        label={t('profile.playerzone.hideIndex')}
        description={t('profile.playerzone.hideIndexDescription')}
      >
        <Switch
          id="switch-hide-rating"
          disabled={updateHideRating.isPending}
          checked={player.hide_rating ?? false}
          onCheckedChange={(isHidden) => updateHideRating.mutate({ hide_rating: isHidden })}
        />
      </SettingRow>
    </div>
  );
};

type SettingRowProps = { id: string; label: ReactNode; description: string; children?: ReactNode };

const SettingRow = ({ id, label, description, children }: SettingRowProps) => (
  <Field orientation="horizontal">
    <FieldContent>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <FieldDescription>{description}</FieldDescription>
    </FieldContent>
    {children}
  </Field>
);
