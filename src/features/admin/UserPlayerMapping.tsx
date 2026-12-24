import { PullToRefresh } from '@/components/PullToRefresh';
import { AppBar } from '@/components/ui/appbar';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Item, ItemActions, ItemContent, ItemMedia, ItemTitle } from '@/components/ui/item';
import { useDialogs } from '@/contexts/DialogsProvider';
import { queryClient } from '@/lib/queryClient';
import { GamesRepository } from '@/repository/GamesRepository';
import { adminKeys, useUnlinkedPlayers } from '@/tanstack/admin';
import { gamesKeys } from '@/tanstack/games';
import { playerDataKeys } from '@/tanstack/player_data';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { useGrants } from '../auth/GrantsContext';

const UserPlayerMapping = () => {
  const { t } = useTranslation();
  const { user } = useGrants();
  const dialogs = useDialogs();
  const { data = [], refetch } = useUnlinkedPlayers();

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col">
      <AppBar className="!border-b !shadow-sm" primaryAction="back" navigateBackPath="/admin" user={user} />
      <main className="flex-1 size-full pb-safe-bottom overflow-y-auto">
        <PullToRefresh onRefresh={() => refetch()}>
          <div className="mx-auto flex w-full max-w-6xl flex-col p-2 gap-2 lg:grid lg:grid-cols-2 lg:p-4 xl:grid-cols-3">
            {data.map((row) => (
              <Item key={row.player} variant={'outline'}>
                <ItemMedia>
                  <Avatar className={'mr-2'}>
                    <AvatarImage src={row.rg_avatar_url || undefined} alt={row.display_name || undefined} />
                    <AvatarFallback>{row.display_name ? row.display_name[0] : 'U'}</AvatarFallback>
                  </Avatar>
                </ItemMedia>
                <ItemContent>
                  <ItemTitle>{row.display_name}</ItemTitle>
                </ItemContent>
                <ItemActions>
                  <Button
                    onClick={async () => {
                      const result = await dialogs.selectSingleUser();

                      if (result) {
                        const isConfirmed = await dialogs.confirm(
                          t('admin.merge.confirm', { guest: row.display_name, user: result.name })
                        );

                        if (!isConfirmed) {
                          toast.info(t('admin.merge.cancelled'));
                          return;
                        }

                        const { error } = await GamesRepository.mergeGuestPlayer(row.player, result.id);
                        if (error) {
                          toast.error(error.message);
                        } else {
                          toast.success(t('admin.merge.success'));

                          queryClient.invalidateQueries({ queryKey: gamesKeys.all });
                          queryClient.invalidateQueries({ queryKey: adminKeys.unlinkedPlayers() });
                          queryClient.invalidateQueries({ queryKey: playerDataKeys.all });
                        }
                      }
                    }}
                  >
                    {t('admin.merge.assign')}
                  </Button>
                </ItemActions>
              </Item>
            ))}
          </div>
        </PullToRefresh>
      </main>
    </div>
  );
};

export default UserPlayerMapping;
