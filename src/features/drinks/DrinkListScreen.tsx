import { ListError, ListSectionHeader, ListSkeleton } from '@/components/list/ListParts';
import { PullToRefresh } from '@/components/PullToRefresh';
import { Alert } from '@/components/ui/alert';
import { AppBar } from '@/components/ui/appbar';
import { Button } from '@/components/ui/button';
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty';
import { useDialogs } from '@/contexts/DialogsProvider';
import { Has } from '@/hooks/useGrants';
import { errorReason } from '@/lib/userError';
import {
  useDeleteDrinkMutation,
  useDrinks,
  useInsertDrinkMutation,
  useInsertHistoryEntryMutation,
  useUpdateDrinkMutation,
} from '@/tanstack/drinks';
import { groupBy, nameOfProductType } from '@/utils';
import { captureException } from '@sentry/react';
import { CupSoda, Pencil, PencilOff, Plus } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { useGrants } from '../auth/GrantsContext';
import EditDrinkDialog from './dialog/EditDrinkDialog';
import { CartBar } from './list/CartBar';
import { DrinkCounterButtons, DrinkEditButtons, DrinkRow } from './list/DrinkRow';
import { TypeFilter, useVisibleTypes } from './list/TypeFilter';
import { useCart } from './list/useCart';

export const EMPTY_DRINK: Drink = {
  imageUrl: '',
  name: '',
  price: 0,
  active: false,
  deleted: false,
  id: '',
  stock: 0,
  type: 'Drink',
};

/**
 * The drinks people take from the fridge: choose some, then book them on the own account. People who may edit drinks
 * can switch to an edit mode.
 *
 * The rows, the bar at the bottom, the filter and the chosen drinks (useCart) are in list/.
 */
const DrinkListScreen = () => {
  const { t } = useTranslation();
  const { user, hasPerm } = useGrants();
  const { data: drinks = [], error, refetch, isLoading } = useDrinks();
  const [isEditing, setIsEditing] = useState(false);
  const { visibleTypes, toggleType } = useVisibleTypes();
  const cart = useCart();
  const bookDrinks = useInsertHistoryEntryMutation(user);
  const { editDrink, confirmDelete } = useDrinkEditing();

  const canPurchase = hasPerm('drinks.purchase');
  const allTypes = [...new Set(drinks.map((drink) => drink.type))].sort();
  const shownDrinks = drinks.filter((drink) => visibleTypes.includes(drink.type)).sort(activeFirstThenByName);
  // A real array: `.map` on a Map iterator needs iterator helpers (missing before Safari 18.4).
  const drinksByType = Array.from(groupBy(shownDrinks, (drink) => drink.type).entries());

  const bookCart = () => {
    bookDrinks.mutate(
      { drinks: cart.list },
      {
        onSuccess: () => {
          cart.clear();
          toast.success(t('drinks.bookSuccess'));
        },
        onError: (error) => {
          captureException(error);
          const message = error?.message ?? t('drinks.bookError');
          toast.error(message);
          // Reported a second time together with the chosen drinks.
          captureException(Error(message), (scope) => {
            scope.clear();
            scope.setExtra('drinks', JSON.stringify(cart.list));
            return scope;
          });
        },
      }
    );
  };

  const buttonsOf = (drink: Drink) => {
    if (isEditing) return <DrinkEditButtons onEdit={() => editDrink(drink)} onDelete={() => confirmDelete(drink)} />;
    if (!canPurchase || !drink.active) return null;
    return (
      <DrinkCounterButtons
        count={cart.countOf(drink)}
        onAdd={() => cart.add(drink)}
        onRemove={() => cart.remove(drink)}
      />
    );
  };

  const list = () => {
    if (isLoading) return <ListSkeleton rows={6} />;
    if (error) {
      return (
        <ListError
          title={t('drinks.loadError')}
          description={error.message}
          retryLabel={t('challenge.list.retry')}
          onRetry={() => refetch()}
        />
      );
    }
    if (shownDrinks.length === 0) return <NoDrinks />;
    return drinksByType.map(([type, drinksOfType]) => (
      // Two drinks per row on wider screens.
      <section key={type} className="flex flex-col gap-2 lg:grid lg:grid-cols-2">
        {allTypes.length > 1 && (
          <ListSectionHeader
            title={nameOfProductType(type as ProductType)}
            count={drinksOfType.length}
            className="lg:col-span-2"
          />
        )}
        {drinksOfType.map((drink) => (
          <DrinkRow key={drink.id} drink={drink} count={cart.countOf(drink)}>
            {buttonsOf(drink)}
          </DrinkRow>
        ))}
      </section>
    ));
  };

  return (
    <div>
      <AppBar
        className="!border-b !shadow-sm"
        title={t('drinks.drinks')}
        user={user}
        actions={
          <Has perm={'drinks.edit'}>
            <Button
              size={'icon-lg'}
              variant={'ghost'}
              aria-label={t('drinks.createDrink')}
              onClick={() => editDrink(EMPTY_DRINK)}
            >
              <Plus />
            </Button>
            <Button
              size={'icon-lg'}
              variant={isEditing ? 'secondary' : 'ghost'}
              aria-label={t('drinks.editMode')}
              aria-pressed={isEditing}
              onClick={() => setIsEditing(!isEditing)}
            >
              {isEditing ? <PencilOff /> : <Pencil />}
            </Button>
          </Has>
        }
      />
      <main className="flex-1 size-full pb-safe-bottom">
        <PullToRefresh onRefresh={() => refetch()}>
          <div
            className="mx-auto flex w-full max-w-5xl flex-col gap-2 p-2"
            style={{ paddingBottom: 'calc(6.5rem + env(safe-area-inset-bottom))' }}
          >
            {isEditing && <EditModeHint onDone={() => setIsEditing(false)} />}
            {!canPurchase && !isLoading && (
              <Alert variant="info">
                <CupSoda />
                <span>{t('drinks.noPurchasePermission')}</span>
              </Alert>
            )}

            {allTypes.length > 1 && <TypeFilter types={allTypes} visible={visibleTypes} onToggle={toggleType} />}
            {list()}
          </div>
        </PullToRefresh>
      </main>

      <Has perm={'drinks.purchase'}>
        {cart.totalCount > 0 && (
          <CartBar
            count={cart.totalCount}
            price={cart.totalPrice}
            isBooking={bookDrinks.isPending}
            onClear={cart.clear}
            onBook={bookCart}
          />
        )}
      </Has>
    </div>
  );
};

const activeFirstThenByName = (a: Drink, b: Drink) =>
  Number(b.active) - Number(a.active) || (a.name ?? '').localeCompare(b.name ?? '', 'de');

/** Creating, changing and deleting drinks. */
const useDrinkEditing = () => {
  const { t } = useTranslation();
  const dialogs = useDialogs();
  const insertDrink = useInsertDrinkMutation();
  const updateDrink = useUpdateDrinkMutation();
  const deleteDrink = useDeleteDrinkMutation();

  /** Opens the form; a drink without an id is created. */
  const editDrink = async (drink: Drink) => {
    const result = await dialogs.open(EditDrinkDialog, { drink });
    if (!result) return;
    if (!drink.id) {
      insertDrink.mutate(result, {
        onSuccess: () => toast.success(t('drinks.addSuccess')),
        onError: (error) => toast.error(t('drinks.addError', { error: errorReason(error) })),
      });
    } else {
      updateDrink.mutate(result, {
        onSuccess: () => toast.success(t('drinks.updateSuccess')),
        onError: (error) => toast.error(t('drinks.updateError', { error: errorReason(error) })),
      });
    }
  };

  const confirmDelete = async (drink: Drink) => {
    if (!(await dialogs.confirm(t('drinks.confirmDrinkDeletion')))) return;
    deleteDrink.mutate(drink, {
      onSuccess: () => toast.success(t('drinks.deletionSuccess')),
      onError: (error) => toast.error(t('drinks.deletionError', { error: errorReason(error) })),
    });
  };

  return { editDrink, confirmDelete };
};

const EditModeHint = ({ onDone }: { onDone: () => void }) => {
  const { t } = useTranslation();
  return (
    <Alert variant="info" className="mx-0">
      <Pencil />
      <div className="flex items-center justify-between gap-2">
        <span>{t('drinks.editModeHint')}</span>
        <Button size="sm" variant="outline" onClick={onDone}>
          {t('drinks.editDone')}
        </Button>
      </div>
    </Alert>
  );
};

const NoDrinks = () => {
  const { t } = useTranslation();
  return (
    <Empty className="mt-8">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <CupSoda />
        </EmptyMedia>
        <EmptyTitle>{t('drinks.noDrinks')}</EmptyTitle>
        <EmptyDescription>{t('drinks.noDrinksDescription')}</EmptyDescription>
      </EmptyHeader>
    </Empty>
  );
};

export default DrinkListScreen;
