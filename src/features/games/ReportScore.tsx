import { useCreateMatch, usePlayers } from '@/tanstack/games';
import { useState } from 'react';
import { v4 as uuid, v4 } from 'uuid';

import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Dialog,
  DialogBody,
  DialogClose,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Field, FieldContent, FieldDescription, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Item, ItemActions, ItemContent, ItemHeader, ItemMedia, ItemTitle } from '@/components/ui/item';
import { Separator } from '@/components/ui/separator';
import { Switch } from '@/components/ui/switch';
import { DialogProps, useDialogs } from '@/contexts/DialogsProvider';
import { Has } from '@/hooks/useGrants';
import { cn } from '@/lib/utils';
import { formatDateToDatabase } from '@/utils';
import { captureException } from '@sentry/react';
import { Plus, Search, Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { useGrants } from '../auth/GrantsContext';
import { userErrorMessage } from '@/lib/userError';
import { StartLevel } from '@/lib/startLevels';
import { StartLevelSelect } from './StartLevelSelect';

type Props = {
  options: (Player | PlayerWithSimpleUser)[];
  selected: PlayerWithSimpleUser[];
  loading: boolean;
  label: string;
  value: PlayerSelection;
  disabled: boolean;
  onSelect: (value: PlayerSelection) => void;
  onRemove?: () => void;
};
const SelectPlayer = ({ options, selected, loading, label, value, disabled, onSelect, onRemove }: Props) => {
  const { t } = useTranslation();
  const dialogs = useDialogs();

  const displayName = value && 'name' in value ? value.name : (value?.display_name ?? t('games.unknown'));
  const avatarUrl = value && 'avatarUrl' in value ? (value?.avatarUrl ?? value?.rg_avatar_url ?? '') : '';
  const isGuest = value && value.linked_user_id === null;

  return (
    <Item
      variant={'outline'}
      className="pr-1"
      {...(!disabled && {
        onClick: async () => {
          const result = await dialogs.open(SelectPlayerDialog, {
            options: options,
            selectedPlayers: selected,
          });
          if (result) {
            onSelect(result);
          }
        },
      })}
    >
      <div className="w-full h-full flex flex-row min-w-0">
        <ItemMedia>
          <Avatar className={'mr-2'}>
            <AvatarImage src={avatarUrl || undefined} alt={displayName || undefined} />
            <AvatarFallback>{displayName ? displayName[0] : 'U'}</AvatarFallback>
          </Avatar>
        </ItemMedia>
        <ItemContent className="min-w-0 flex-1">
          <div>
            <div
              className={cn('truncate', {
                disabled: 'text-muted-foreground',
              })}
            >
              {loading ? t('games.report.loading') : (displayName ?? t('games.report.notSelected'))}
            </div>
            <div
              className={cn('text-xs text-muted-foreground truncate', {
                disabled: 'text-muted',
              })}
            >
              {isGuest ? t('games.report.guestPlayer') : (value?.rg_id ?? label)}
            </div>
          </div>
        </ItemContent>
        {onRemove && (
          <ItemActions>
            <Button
              variant={'ghost'}
              size={'icon-lg'}
              onClick={(e) => {
                e.stopPropagation();
                onRemove();
              }}
            >
              <Trash2 />
            </Button>
          </ItemActions>
        )}
      </div>
    </Item>
  );
};

export type PlayerSelection = PlayerWithSimpleUser | Player | null;

const ReportScore = ({ open, onClose, payload }: DialogProps<{ eventId?: string }>) => {
  const { t } = useTranslation();
  const { eventId } = payload ?? {};
  const [sets, setSets] = useState<MatchSet[]>([
    {
      id: '',
      created_at: '',
      set_number: 1,
      match: '',
      team_a_score: 0,
      team_b_score: 0,
      type: 'normal',
      set_awarded: null,
    },
  ]);
  const { user } = useGrants();

  const createMatch = useCreateMatch();

  const [rating_enabled, setRatingEnabled] = useState(true);
  const [is_public, setIsPublic] = useState(true);
  const [speziEnabled, setSpeziEnabled] = useState(false);
  const [speziA, setSpeziA] = useState<string>('');
  const [speziB, setSpeziB] = useState<string>('');
  const [speziSetAwarded, setSpeziSetAwarded] = useState(false);
  const [player1a, setPlayer1a] = useState<PlayerSelection>(null);
  const [player2a, setPlayer2a] = useState<PlayerSelection>(null);
  const [player1b, setPlayer1b] = useState<PlayerSelection>(null);
  const [player2b, setPlayer2b] = useState<PlayerSelection>(null);

  const { data, isLoading } = usePlayers(user);

  if (data?.me && !player1a) {
    setPlayer1a(data.me);
  }

  const saveScores = () => {
    if (!player1a) {
      toast.error(t('games.report.playerMissing', { player: 1, team: 'A' }));
      return;
    }
    if (!player2a) {
      toast.error(t('games.report.playerMissing', { player: 2, team: 'A' }));
      return;
    }
    if (!player1b) {
      toast.error(t('games.report.playerMissing', { player: 1, team: 'B' }));
      return;
    }
    if (!player2b) {
      toast.error(t('games.report.playerMissing', { player: 2, team: 'B' }));
      return;
    }
    if (sets.length <= 0) {
      toast.error(t('games.report.noSets'));
      return;
    }
    for (const set of sets) {
      if (set.team_a_score === 0 && set.team_b_score === 0) {
        toast.error(t('games.report.scoresNeeded', { set: set.set_number }));
        return;
      }
      if (set.team_a_score === set.team_b_score) {
        toast.error(t('games.report.noDraw', { set: set.set_number }));
        return;
      }
    }

    const resolveInfo = (p: Player | PlayerWithSimpleUser) => {
      if ('name' in p) {
        return {
          // The player id, not the user id: they differ for accounts created since the
          // random-player-id change (linked via linked_user_id). Fallback for a user without a
          // player row, which add_match_with_sets then creates.
          id: (p as PlayerWithSimpleUser & { player?: string }).player ?? p.id,
          name: p.name,
          level: null,
        };
      }
      return {
        id: p.player,
        name: p.display_name || 'Unbekannt',
        // Only used when the guest is new (the start level of their Hub index).
        level: p.start_level as StartLevel | null,
      };
    };

    const p1a = resolveInfo(player1a);
    const p2a = resolveInfo(player2a);
    const p1b = resolveInfo(player1b);
    const p2b = resolveInfo(player2b);

    const getLastName = (fullName: string) => {
      const parts = fullName.trim().split(' ');
      return parts.pop() || fullName;
    };

    const team_a_name = `${getLastName(p1a.name)}/${getLastName(p2a.name)}`;
    const team_b_name = `${getLastName(p1b.name)}/${getLastName(p2b.name)}`;

    const playerNamesMapping: { [key: string]: string } = {};
    [p1a, p2a, p1b, p2b].forEach((p) => {
      playerNamesMapping[p.id] = p.name;
    });

    const speziANum = speziA !== '' ? parseInt(speziA, 10) : null;
    const speziBNum = speziB !== '' ? parseInt(speziB, 10) : null;
    const speziSet =
      speziANum !== null || speziBNum !== null
        ? { team_a_score: speziANum ?? 0, team_b_score: speziBNum ?? 0, set_awarded: speziSetAwarded }
        : null;

    createMatch.mutate(
      {
        sets,
        team_a: {
          name: team_a_name,
          player_1: p1a.id,
          player_1_level: p1a.level,
          player_2: p2a.id,
          player_2_level: p2a.level,
        },
        team_b: {
          name: team_b_name,
          player_1: p1b.id,
          player_1_level: p1b.level,
          player_2: p2b.id,
          player_2_level: p2b.level,
        },
        rating_enabled: rating_enabled,
        is_public: is_public,
        created_by: user?.id,
        playerNamesMapping,
        event: eventId,
        spezi_set: speziSet,
      },
      {
        onSuccess: () => onClose(),
        onError: (error) => {
          captureException(error);
          toast.error(userErrorMessage(error, 'errors.mutation'));
        },
      }
    );
  };

  return (
    <Dialog open={open} onOpenChange={(isOpen) => !isOpen && onClose()}>
      <DialogContent variant={'fullscreen'}>
        <DialogHeader variant={'appbar'}>
          <DialogTitle className="flex-1">{t('games.report.title')}</DialogTitle>
          <DialogClose />
        </DialogHeader>
        <DialogBody>
          <div className="flex flex-col w-full gap-2">
            <div className="flex flex-row w-full px-2 gap-2">
              <div className="font-bold flex-1">{t('games.report.teamA')}</div>
              <div className="font-bold flex-1">{t('games.report.teamB')}</div>
            </div>

            <div className="flex flex-row w-full gap-2">
              <div className="font-bold flex-1 min-w-0">
                <SelectPlayer
                  options={data?.players ?? []}
                  selected={[player1a, player2a, player2b, player1b].filter(
                    (x): x is PlayerWithSimpleUser => x !== null
                  )}
                  loading={isLoading}
                  label={t('games.report.player1')}
                  value={player1a}
                  disabled={data?.me ? true : false}
                  onSelect={(value) => setPlayer1a(value)}
                />
              </div>
              <div className="font-bold flex-1 min-w-0">
                <SelectPlayer
                  options={data?.players ?? []}
                  selected={[player1a, player2a, player2b, player1b].filter(
                    (x): x is PlayerWithSimpleUser => x !== null
                  )}
                  loading={isLoading}
                  label={t('games.report.player1')}
                  value={player1b}
                  disabled={false}
                  onSelect={(value) => setPlayer1b(value)}
                  {...(player1b && { onRemove: () => setPlayer1b(null) })}
                />
              </div>
            </div>

            <div className="flex flex-row w-full gap-2">
              <div className="font-bold flex-1 min-w-0">
                <SelectPlayer
                  options={data?.players ?? []}
                  selected={[player1a, player2a, player2b, player1b].filter(
                    (x): x is PlayerWithSimpleUser => x !== null
                  )}
                  loading={isLoading}
                  label={t('games.report.player2')}
                  value={player2a}
                  disabled={false}
                  onSelect={(value) => setPlayer2a(value)}
                  {...(player2a && { onRemove: () => setPlayer2a(null) })}
                />
              </div>
              <div className="font-bold flex-1 min-w-0">
                <SelectPlayer
                  options={data?.players ?? []}
                  selected={[player1a, player2a, player2b, player1b].filter(
                    (x): x is PlayerWithSimpleUser => x !== null
                  )}
                  loading={isLoading}
                  label={t('games.report.player2')}
                  value={player2b}
                  disabled={false}
                  onSelect={(value) => setPlayer2b(value)}
                  {...(player2b && { onRemove: () => setPlayer2b(null) })}
                />
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <Item variant={'outline'}>
                <ItemHeader>
                  <ItemTitle>{t('games.sets')}</ItemTitle>
                </ItemHeader>
                <ItemContent>
                  {sets.map((x) => (
                    <div key={x.id} className="border-b">
                      <Item className="p-0 pb-2">
                        <ItemContent className="flex flex-row gap-2">
                          <div className="flex-1">
                            <Input
                              type="number"
                              value={x.team_a_score.toString()}
                              onChange={(e) =>
                                setSets(
                                  sets.map((y) => (y.id === x.id ? { ...x, team_a_score: Number(e.target.value) } : y))
                                )
                              }
                            />
                          </div>
                          <div className="flex-1">
                            <Input
                              type="number"
                              value={x.team_b_score.toString()}
                              onChange={(e) =>
                                setSets(
                                  sets.map((y) => (y.id === x.id ? { ...x, team_b_score: Number(e.target.value) } : y))
                                )
                              }
                            />
                          </div>
                          <div className="flex-shrink">
                            <Button
                              variant={'ghost'}
                              onClick={() =>
                                setSets([
                                  ...sets
                                    .filter((y) => y.set_number !== x.set_number)
                                    .map((y, i) => ({ ...y, set_number: i + 1 })),
                                ])
                              }
                            >
                              <Trash2 />
                            </Button>
                          </div>
                        </ItemContent>
                      </Item>
                    </div>
                  ))}

                  <div className="w-full flex justify-center p-2">
                    <Button
                      onClick={() =>
                        setSets([
                          ...sets,
                          {
                            id: uuid(),
                            created_at: formatDateToDatabase(new Date()),
                            set_number: sets.length + 1,
                            match: '',
                            team_a_score: 0,
                            team_b_score: 0,
                            type: 'normal',
                            set_awarded: null,
                          },
                        ])
                      }
                    >
                      <Plus />
                    </Button>
                  </div>
                </ItemContent>
              </Item>

              <Item variant={'outline'}>
                <ItemContent>
                  <div className="flex flex-col gap-3 w-full">
                    <div className="flex items-center gap-2">
                      <Checkbox
                        id="spezi-enabled"
                        checked={speziEnabled}
                        onCheckedChange={(v) => {
                          setSpeziEnabled(!!v);
                          if (!v) {
                            setSpeziA('');
                            setSpeziB('');
                            setSpeziSetAwarded(false);
                          }
                        }}
                      />
                      <label htmlFor="spezi-enabled" className="text-sm font-medium cursor-pointer">
                        {t('matches.spezi.enable')}
                      </label>
                    </div>
                    {speziEnabled && (
                      <>
                        <div className="flex gap-4">
                          <div className="flex-1 flex flex-col gap-1">
                            <span className="text-xs text-muted-foreground">{t('matches.spezi.teamA')}</span>
                            <Input
                              type="number"
                              min={0}
                              value={speziA}
                              onChange={(e) => setSpeziA(e.target.value)}
                              placeholder="0"
                            />
                          </div>
                          <div className="flex-1 flex flex-col gap-1">
                            <span className="text-xs text-muted-foreground">{t('matches.spezi.teamB')}</span>
                            <Input
                              type="number"
                              min={0}
                              value={speziB}
                              onChange={(e) => setSpeziB(e.target.value)}
                              placeholder="0"
                            />
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <Checkbox
                            id="spezi-set-awarded"
                            checked={speziSetAwarded}
                            onCheckedChange={(v) => setSpeziSetAwarded(!!v)}
                          />
                          <label htmlFor="spezi-set-awarded" className="text-sm cursor-pointer">
                            {t('matches.spezi.setAwarded')}
                          </label>
                        </div>
                      </>
                    )}
                  </div>
                </ItemContent>
              </Item>

              <Item variant={'outline'}>
                <ItemContent>
                  <Field orientation={'horizontal'}>
                    <FieldContent>
                      <FieldLabel htmlFor="switch-index">{t('games.index')}</FieldLabel>
                      <FieldDescription>{t('games.report.ratingDescription')}</FieldDescription>
                    </FieldContent>
                    <Switch id="switch-index" checked={rating_enabled} onCheckedChange={(e) => setRatingEnabled(e)} />
                  </Field>
                </ItemContent>
              </Item>

              <Item variant={'outline'}>
                <ItemContent>
                  <Field orientation={'horizontal'}>
                    <FieldContent>
                      <FieldLabel htmlFor="switch-public">{t('games.report.visibility')}</FieldLabel>
                      <FieldDescription>{t('games.report.visibilityDescription')}</FieldDescription>
                    </FieldContent>
                    <Switch id="switch-public" checked={is_public} onCheckedChange={(e) => setIsPublic(e)} />
                  </Field>
                </ItemContent>
              </Item>
            </div>
          </div>
        </DialogBody>
        <DialogFooter variant="fullscreen">
          <div className="flex w-full justify-even gap-4">
            <DialogClose render={<Button variant="outline">{t('common.cancel')}</Button>} />
            <Button onClick={saveScores}>{t('common.save')}</Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
export default ReportScore;

const SelectPlayerDialog = ({
  open,
  onClose,
  payload,
}: DialogProps<
  { options: (Player | PlayerWithSimpleUser)[]; selectedPlayers: PlayerWithSimpleUser[] },
  PlayerSelection
>) => {
  const { t } = useTranslation();

  const [searchString, setSearchString] = useState('');
  const dialogs = useDialogs();

  return (
    <Dialog open={open} onOpenChange={(isOpen) => !isOpen && onClose(null)}>
      <DialogContent variant={'fullscreen'}>
        <DialogHeader variant={'appbar'}>
          <DialogTitle className="flex-1">
            <div className="relative w-full max-w-md flex-1">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                type="search"
                value={searchString}
                onChange={(e) => setSearchString(e.target.value)}
                className="w-full rounded-full bg-muted/50 pl-9 focus-visible:bg-background"
              />
            </div>
          </DialogTitle>
          <DialogClose />
        </DialogHeader>
        <DialogBody>
          <div className="flex-1 min-h-0 overflow-y-auto flex flex-col">
            <Has perm={'games.create.guest-player'}>
              <Item key={'guestplayer'}>
                <ItemMedia>
                  <Avatar className={'mr-2'}>
                    <AvatarFallback className={'text-xs'}>
                      <Plus className="size-4" />
                    </AvatarFallback>
                  </Avatar>
                </ItemMedia>
                <ItemContent className="flex flex-row w-full">
                  <ItemTitle className="flex-1">{t('games.report.newGuestPlayer')}</ItemTitle>
                  <ItemActions className="flex-shrink">
                    <Button
                      onClick={async () => {
                        const result = await dialogs.open(CreatePlayerDialog, null);
                        if (result) {
                          onClose(result);
                        }
                      }}
                    >
                      {t('games.report.create')}
                    </Button>
                  </ItemActions>
                </ItemContent>
              </Item>
              <Separator />
            </Has>

            {payload.options
              .filter(
                (x) =>
                  searchString === '' ||
                  ('name' in x ? x.name : (x.display_name ?? '')).toLowerCase().includes(searchString.toLowerCase())
              )
              .map((user) => {
                const displayName = 'name' in user ? user.name : (user?.display_name ?? t('games.unknown'));
                const avatarUrl = 'avatarUrl' in user ? (user?.avatarUrl ?? user?.rg_avatar_url ?? '') : '';
                const disabled = payload.selectedPlayers.map((x) => x.player).includes(user.player);

                const disabledStyles = 'data-[disabled=true]:pointer-events-none data-[disabled=true]:opacity-50';

                return (
                  <Item
                    data-disabled={disabled}
                    key={user.player}
                    onClick={() => !disabled && onClose(user)}
                    className={disabledStyles}
                  >
                    <ItemMedia>
                      <Avatar className={'mr-2'}>
                        <AvatarImage src={avatarUrl || undefined} alt={displayName || undefined} />
                        <AvatarFallback>{displayName[0]}</AvatarFallback>
                      </Avatar>
                    </ItemMedia>
                    <ItemContent>
                      <div>
                        <div className="truncate">{displayName}</div>
                        <div className="text-xs text-muted-foreground truncate">
                          {user.linked_user_id === null ? t('games.report.guestPlayer') : t('userName')}
                        </div>
                      </div>
                    </ItemContent>
                  </Item>
                );
              })}
          </div>
        </DialogBody>
      </DialogContent>
    </Dialog>
  );
};

const CreatePlayerDialog = ({ open, onClose }: DialogProps<null, Player | null>) => {
  const { t } = useTranslation();
  const [name, setName] = useState('');

  const [level, setLevel] = useState<StartLevel | null>(null);

  const submit = () => {
    onClose({
      created_at: formatDateToDatabase(new Date()),
      gender: 'm',
      rg_avatar_url: null,
      rg_link: null,
      rg_id: null,
      rg_index: null,
      last_rg_index: null,
      hide_rating: false,
      matches_played: 0,
      player: v4(),
      pro_status: false,
      display_name: name,
      linked_user_id: null,
      rg_fetch_error: null,
      start_level: level,
      ranking_category: null,
      start_hub_index: null,
    });
  };

  return (
    <Dialog open={open} onOpenChange={(isOpen) => !isOpen && onClose(null)}>
      <DialogContent variant={'fullscreen'}>
        <DialogHeader variant={'appbar'}>
          <DialogTitle className="flex-1">{t('games.report.createGuestPlayer')}</DialogTitle>
          <DialogClose />
        </DialogHeader>
        <DialogBody>
          <div className="flex-1 min-h-0 overflow-y-auto flex flex-col gap-4 p-1">
            <Field key={'name'}>
              <FieldLabel htmlFor="name">{t('games.report.playerName')}</FieldLabel>
              <Input id="name" value={name} onChange={(e) => setName(e.target.value)} required />
            </Field>

            <Field>
              <FieldLabel htmlFor="guest-level">{t('games.startLevel.label')}</FieldLabel>
              <StartLevelSelect id="guest-level" value={level} onChange={setLevel} />
              <FieldDescription>{t('games.startLevel.description')}</FieldDescription>
            </Field>
          </div>
        </DialogBody>
        <DialogFooter variant={'fullscreen'}>
          <Button onClick={submit}>{t('common.save')}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
