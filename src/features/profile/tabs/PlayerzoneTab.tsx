import { Button } from "@/components/ui/button";
import { CardContent } from "@/components/ui/card";
import { Field, FieldContent, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { Spinner } from "@/components/ui/spinner";
import { Switch } from "@/components/ui/switch";
import { usePlayer, useUpdateIndexHidden, useUpdatePlayer } from "@/tanstack/player_data";
import { useUpdateAvatarFromPlayerMutation } from "@/tanstack/user";
import { GamesTableUpdate, UserWithGroups } from "@/types/supabaseTypes";
import { Image, UploadCloud } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { errorReason } from '@/lib/userError';
import { START_LEVELS } from "@/features/games/startLevels";

type PlayerPublic = NonNullable<ReturnType<typeof usePlayer>['data']>;

/** RG ID = three letters of the first name + playerzone player number, e.g. SAR221. */
const RG_ID = /^[A-Z]{3}[0-9]+$/;

/** A wrong RG ID (not found) or a profile that could not be read (Playerzone down or changed). */
const rgFetchErrorKey = (code: string) =>
  code === 'invalid_rg_id' || code === 'not_found' ? 'profile.playerzone.rgIdNotFound' : 'profile.playerzone.rgDataUnreadable';

export const PlayerzoneTab = ({ user, player_data }: { user: UserWithGroups; player_data: PlayerPublic | null }) => {
  const { t } = useTranslation();

  const [rgId, setRgId] = useState(player_data?.rg_id ?? '');
  const [gender, setGender] = useState(player_data?.gender ?? '');
  const [loading, setLoading] = useState(false);

  const updateHideRatingMutation = useUpdateIndexHidden(user);
  const updatePlayer = useUpdatePlayer(user);
  const updateAvatarFromPlayer = useUpdateAvatarFromPlayerMutation(user);

  const normalizedRgId = rgId.trim().toUpperCase();
  // Why Playerzone could not be read for the stored RG ID; hidden while the user types a different one.
  const fetchError = normalizedRgId === (player_data?.rg_id ?? '') ? player_data?.rg_fetch_error : null;

  const onSaveRgIdClick = async () => {
    if (normalizedRgId !== '' && !RG_ID.test(normalizedRgId)) {
      toast.warning(t('profile.playerzone.invalidRgId'));
      return;
    }
    if (gender === "") {
      toast.error(t('profile.playerzone.noGender'));
      return;
    }
    // rg_index / rg_avatar_url are reset server-side when rg_id changes, then refilled from playerzone
    const updates: GamesTableUpdate<'players'> = {
      rg_id: normalizedRgId === '' ? null : normalizedRgId,
      gender: gender,
    };
    updatePlayer.mutate(
      { updates },
      {
        onError: (error) => toast.error(t('profile.playerzone.updateError', { error: errorReason(error) })),
        onSuccess: () => {
          // Show what was stored (upper case, trimmed), so Save disables again.
          setRgId(normalizedRgId);
          toast.success(t('profile.playerzone.updateSuccess'));
        },
      }
    );
  };

  const handleChangeProfilePicture = () => {
    setLoading(true);
    updateAvatarFromPlayer.mutate(
      { avatarUrl: player_data?.rg_avatar_url },
      {
        onSuccess: () => toast.success(t('profile.playerzone.avatarSuccess')),
        onError: (error) => toast.error(t('profile.playerzone.avatarError', { error: errorReason(error) })),
        onSettled: () => setLoading(false),
      }
    );
  };

  // Saved right away, like the hide switch: both only change how the player is ranked.
  const saveRankingSetting = (updates: GamesTableUpdate<'players'>) =>
    updatePlayer.mutate(
      { updates },
      {
        onError: (error) => toast.error(t('profile.playerzone.updateError', { error: errorReason(error) })),
        onSuccess: () => toast.success(t('profile.playerzone.updateSuccess')),
      }
    );

  const categories = [
    { label: t('games.ranking.open'), value: 'open' },
    { label: t('games.ranking.women'), value: 'women' },
  ];
  const startLevels = [
    { label: t('games.startLevel.none'), value: 'none' },
    ...START_LEVELS.map((level) => ({ label: t(`games.startLevel.${level}`), value: level })),
  ];
  const hasRgIndex = (player_data?.rg_index ?? 0) > 0;

  const genders = [
    { label: t('profile.playerzone.genderOpen'), value: "m" },
    { label: t('profile.playerzone.genderWomen'), value: "w" },
  ];

  return (
    <>
      <CardContent>
        <div className='space-y-6 lg:col-span-2'>
          <div className='mb-6 w-full space-y-2'>
            <div className='flex items-center gap-4'>
              <div className='flex h-20 w-20 cursor-pointer items-center justify-center overflow-hidden rounded-full border border-dashed hover:opacity-95'>
                {player_data?.rg_avatar_url ? (
                  <img src={player_data.rg_avatar_url} alt={t('profile.account.avatarPreview')} className='h-full w-full object-cover' />
                ) : (
                  <Image />
                )}
              </div>
              <div className='flex items-center gap-2'>
                <Button type='button' variant='outline' disabled={!player_data?.rg_avatar_url} onClick={handleChangeProfilePicture} className='flex items-center gap-2'>
                  <UploadCloud />
                  {t('profile.playerzone.useAsAvatar')}
                </Button>
              </div>
            </div>
            <div className='w-full space-y-4'>
              <div className='w-full space-y-1'>
                <Label className='leading-5' htmlFor='rgId'>
                  {t('profile.playerzone.rgIdLabel')}
                </Label>
                <div className='relative'>
                  <Input
                    id='rgId'
                    type='text'
                    autoCapitalize='characters'
                    autoComplete='off'
                    placeholder={t('profile.playerzone.rgIdPlaceholder')}
                    value={rgId}
                    onChange={(e) => setRgId(e.target.value)}
                    aria-invalid={!!fetchError}
                    aria-describedby={fetchError ? 'rgId-error rgId-hint' : 'rgId-hint'}
                  />
                </div>
                {fetchError && (
                  <p id='rgId-error' className='text-xs text-destructive'>
                    {t(rgFetchErrorKey(fetchError), { rgId: player_data?.rg_id })}
                  </p>
                )}
                <p id='rgId-hint' className='text-xs text-muted-foreground'>{t('profile.playerzone.rgIdHint')}</p>
              </div>
              <div className='w-full space-y-1'>
                <Label className='leading-5' htmlFor='gender'>
                  {t('profile.playerzone.gender')}
                </Label>
                <div className='relative'>
                  <Select items={genders} value={gender} onValueChange={(value) => value && setGender(value)}>
                    <SelectTrigger className="w-full">
                      <SelectValue placeholder={t('profile.playerzone.genderPlaceholder')} />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectGroup>
                        {genders.map((item) => (
                          <SelectItem key={item.value} value={item.value}>
                            {item.label}
                          </SelectItem>
                        ))}
                      </SelectGroup>
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </div>
          </div>
          <div className='flex justify-end'>
            <Button
              type='submit'
              className='max-sm:w-full'
              disabled={loading || (normalizedRgId === (player_data?.rg_id ?? '') && gender === player_data?.gender && !fetchError)}
              onClick={onSaveRgIdClick}
            >
              {loading && <Spinner />}
              {t('profile.playerzone.saveChanges')}
            </Button>
          </div>
        </div>
        <Separator className="my-6" />
        {
          player_data !== null && (
            <div className="space-y-6">
              {
                (player_data.rg_index !== null && player_data.rg_index > 0) && (
                  <Field orientation="horizontal">
                    <FieldContent>
                      <FieldLabel htmlFor="rg-index">{player_data.rg_index}</FieldLabel>
                      <FieldDescription>{t('profile.playerzone.rgIndex')}</FieldDescription>
                    </FieldContent>
                  </Field>
                )
              }
              <Field orientation="horizontal">
                <FieldContent>
                  <FieldLabel htmlFor="ranking-category">{t('profile.playerzone.rankingCategory')}</FieldLabel>
                  <FieldDescription>{t('profile.playerzone.rankingCategoryDescription')}</FieldDescription>
                </FieldContent>
                <Select
                  items={categories}
                  value={player_data.ranking_category ?? 'open'}
                  onValueChange={(value) => value && value !== player_data.ranking_category && saveRankingSetting({ ranking_category: value })}
                >
                  <SelectTrigger id="ranking-category" className="w-36 shrink-0">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      {categories.map((item) => (
                        <SelectItem key={item.value} value={item.value}>
                          {item.label}
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </Field>
              {!hasRgIndex && (
                <Field orientation="horizontal">
                  <FieldContent>
                    <FieldLabel htmlFor="start-level">{t('profile.playerzone.startLevel')}</FieldLabel>
                    <FieldDescription>{t('profile.playerzone.startLevelDescription')}</FieldDescription>
                  </FieldContent>
                  <Select
                    items={startLevels}
                    value={player_data.start_level ?? 'none'}
                    onValueChange={(value) => {
                      const level = !value || value === 'none' ? null : value;
                      if (level !== player_data.start_level) saveRankingSetting({ start_level: level });
                    }}
                  >
                    <SelectTrigger id="start-level" className="w-36 shrink-0">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectGroup>
                        {startLevels.map((item) => (
                          <SelectItem key={item.value} value={item.value}>
                            {item.label}
                          </SelectItem>
                        ))}
                      </SelectGroup>
                    </SelectContent>
                  </Select>
                </Field>
              )}
              <Field orientation="horizontal">
                <FieldContent>
                  <FieldLabel htmlFor="switch-hide-rating">{t('profile.playerzone.hideIndex')}</FieldLabel>
                  <FieldDescription>
                    {t('profile.playerzone.hideIndexDescription')}
                  </FieldDescription>
                </FieldContent>
                <Switch
                  id="switch-hide-rating"
                  disabled={updateHideRatingMutation.isPending}
                  checked={player_data?.hide_rating ?? false}
                  onCheckedChange={(e) => updateHideRatingMutation.mutate({ hide_rating: e })}
                />
              </Field>
            </div>
          )
        }
      </CardContent>
    </>
  );
};
