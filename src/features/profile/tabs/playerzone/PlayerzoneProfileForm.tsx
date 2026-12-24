import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Spinner } from '@/components/ui/spinner';
import { isValidRgId, normalizeRgId } from '@/lib/rgId';
import { errorReason } from '@/lib/userError';
import { useUpdatePlayer } from '@/tanstack/player_data';
import type { UserWithGroups } from '@/types/supabaseTypes';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { OptionSelect } from './OptionSelect';

type Props = { user: UserWithGroups; player: PlayerPublic | null; busy: boolean };

/** RG ID and gender, saved together with the button. */
export const PlayerzoneProfileForm = ({ user, player, busy }: Props) => {
  const { t } = useTranslation();
  const updatePlayer = useUpdatePlayer(user);
  const [typedRgId, setTypedRgId] = useState(player?.rg_id ?? '');
  const [gender, setGender] = useState(player?.gender ?? '');

  const rgId = normalizeRgId(typedRgId);
  const rgIdChanged = rgId !== (player?.rg_id ?? '');
  // Why Playerzone could not be read for the stored RG ID; hidden while the user types a different one.
  const fetchError = rgIdChanged ? null : player?.rg_fetch_error;
  // After a fetch error, saving the same RG ID again retries it.
  const nothingToSave = !rgIdChanged && gender === player?.gender && !fetchError;

  const save = () => {
    if (!isValidRgId(rgId)) {
      toast.warning(t('profile.playerzone.invalidRgId'));
      return;
    }
    if (gender === '') {
      toast.error(t('profile.playerzone.noGender'));
      return;
    }
    // rg_index / rg_avatar_url are reset server-side when rg_id changes, then refilled from playerzone
    updatePlayer.mutate(
      { updates: { rg_id: rgId === '' ? null : rgId, gender } },
      {
        onError: (error) => toast.error(t('profile.playerzone.updateError', { error: errorReason(error) })),
        onSuccess: () => {
          // Show what was stored (upper case, trimmed), so Save disables again.
          setTypedRgId(rgId);
          toast.success(t('profile.playerzone.updateSuccess'));
        },
      }
    );
  };

  return (
    <div className="space-y-6">
      <div className="w-full space-y-4">
        <div className="w-full space-y-1">
          <Label className="leading-5" htmlFor="rgId">
            {t('profile.playerzone.rgIdLabel')}
          </Label>
          <Input
            id="rgId"
            type="text"
            autoCapitalize="characters"
            autoComplete="off"
            placeholder={t('profile.playerzone.rgIdPlaceholder')}
            value={typedRgId}
            onChange={(event) => setTypedRgId(event.target.value)}
            aria-invalid={!!fetchError}
            aria-describedby={fetchError ? 'rgId-error rgId-hint' : 'rgId-hint'}
          />
          {fetchError && (
            <p id="rgId-error" className="text-xs text-destructive">
              {t(rgFetchErrorKey(fetchError), { rgId: player?.rg_id })}
            </p>
          )}
          <p id="rgId-hint" className="text-xs text-muted-foreground">
            {t('profile.playerzone.rgIdHint')}
          </p>
        </div>
        <div className="w-full space-y-1">
          <Label className="leading-5" htmlFor="gender">
            {t('profile.playerzone.gender')}
          </Label>
          <OptionSelect
            id="gender"
            className="w-full"
            placeholder={t('profile.playerzone.genderPlaceholder')}
            options={[
              { label: t('profile.playerzone.genderOpen'), value: 'm' },
              { label: t('profile.playerzone.genderWomen'), value: 'w' },
            ]}
            value={gender}
            onChange={setGender}
          />
        </div>
      </div>
      <div className="flex justify-end">
        <Button type="submit" className="max-sm:w-full" disabled={busy || nothingToSave} onClick={save}>
          {busy && <Spinner />}
          {t('profile.playerzone.saveChanges')}
        </Button>
      </div>
    </div>
  );
};

/** A wrong RG ID (not found) or a profile that could not be read (Playerzone down or changed). */
const rgFetchErrorKey = (code: string) =>
  code === 'invalid_rg_id' || code === 'not_found'
    ? 'profile.playerzone.rgIdNotFound'
    : 'profile.playerzone.rgDataUnreadable';
