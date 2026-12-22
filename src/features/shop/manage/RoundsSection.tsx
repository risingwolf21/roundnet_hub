import { ListSectionHeader } from '@/components/list/ListParts';
import { Button } from '@/components/ui/button';
import { Item, ItemActions, ItemContent, ItemDescription, ItemTitle } from '@/components/ui/item';
import { useDialogs } from '@/contexts/DialogsProvider';
import { ShopGroup, ShopRound } from '@/repository/ShopRepository';
import { ChevronRight, ClipboardList, Plus } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { ShopRoundDialog } from '../dialogs/ShopRoundDialog';
import { RoundBadge, useDeadline } from '../ShopParts';

/** The group orders that are still running, and the button to start one. */
export const RoundsSection = ({ rounds, groups }: { rounds: ShopRound[]; groups: ShopGroup[] }) => {
  const { t } = useTranslation();
  const dialogs = useDialogs();
  const navigate = useNavigate();
  const deadline = useDeadline();
  const openRound = (id: string) => navigate(`/shop/manage/rounds/${id}`);

  const createRound = async () => {
    const id = await dialogs.open(ShopRoundDialog, { groups });
    if (id) openRound(id);
  };

  return (
    <section className="mb-2 flex flex-col gap-2">
      <ListSectionHeader icon={<ClipboardList />} title={t('shop.round.sectionTitle')} count={rounds.length} />
      {rounds.map((round) => (
        <Item key={round.id} variant="outline" className="cursor-pointer" onClick={() => openRound(round.id)}>
          <ItemContent>
            <ItemTitle className="w-full">
              <span className="truncate">{round.name}</span>
            </ItemTitle>
            <ItemDescription>{t('shop.round.deadline', { date: deadline(round.closes_at) })}</ItemDescription>
          </ItemContent>
          <ItemActions>
            <RoundBadge round={round} />
            <ChevronRight className="size-4 text-muted-foreground" />
          </ItemActions>
        </Item>
      ))}
      <Button variant="outline" className="self-start" onClick={createRound}>
        <Plus />
        {t('shop.rounds.createTitle')}
      </Button>
    </section>
  );
};
