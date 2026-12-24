import { ListSkeleton } from '@/components/list/ListParts';
import { Button } from '@/components/ui/button';
import { Item, ItemActions, ItemContent, ItemDescription, ItemMedia, ItemTitle } from '@/components/ui/item';
import { visibleColor } from '@/features/groups/groupColor';
import { useAllItems } from '@/tanstack/items';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { useGrants } from '../auth/GrantsContext';
import { ItemIcon } from '../keys/itemIcons';
import { SectionEmpty, SectionError, SectionHeader } from './SectionParts';

type ClubItem = NonNullable<ReturnType<typeof useAllItems>['data']>[number];

/** The club's shared items (keys, nets …) with who has them, to take one or hand mine over. */
export const ItemsSection = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  return (
    <section className="flex flex-col gap-2">
      <SectionHeader title={t('home.keys')} onSeeAll={() => navigate('/keys')} />
      <ItemRows />
    </section>
  );
};

const ItemRows = () => {
  const { t } = useTranslation();
  const { data: items = [], isLoading, error, refetch } = useAllItems();
  if (isLoading) return <ListSkeleton rows={1} />;
  if (error) return <SectionError message={t('home.keysLoadError')} onRetry={() => refetch()} />;
  if (items.length === 0) return <SectionEmpty message={t('home.noKeys')} />;
  return items.map((item) => <ItemRow key={item.id} item={item} />);
};

const ItemRow = ({ item }: { item: ClubItem }) => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { user } = useGrants();
  const isMine = item.current_holder === user.id;
  const holderName = item.full_current_holder?.name ?? t('keys.screen.noHolder');
  // The items page opens the matching dialog for this item.
  const dialogPath = `/keys?type=${isMine ? 'handover' : 'take'}&key=${encodeURIComponent(item.id)}`;
  return (
    <Item variant="outline">
      <ItemMedia variant="icon">
        <ItemIcon icon={item.icon} style={{ color: visibleColor(item.color) }} />
      </ItemMedia>
      <ItemContent>
        <ItemTitle>{item.name}</ItemTitle>
        <ItemDescription>{isMine ? t('home.youHoldKey') : holderName}</ItemDescription>
      </ItemContent>
      <ItemActions>
        <Button variant={isMine ? 'default' : 'outline'} size="sm" onClick={() => navigate(dialogPath)}>
          {isMine ? t('handover_key') : t('take_key')}
        </Button>
      </ItemActions>
    </Item>
  );
};
