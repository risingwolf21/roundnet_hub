import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Skeleton } from '@/components/ui/skeleton';
import { Spinner } from '@/components/ui/spinner';
import { errorReason } from '@/lib/userError';
import { useDrinks, useInsertHistoryEntryMutation } from '@/tanstack/drinks';
import { Image, Plus } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { toast } from 'sonner';
import { useGrants } from '../auth/GrantsContext';
import { SectionEmpty, SectionError, SectionHeader } from './SectionParts';

/** The drinks on offer in a row to swipe through; one tap books one. */
export const DrinksSection = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  return (
    <section className="flex flex-col gap-2">
      <SectionHeader title={t('home.drinks')} onSeeAll={() => navigate('/drinks/list')} />
      <DrinksRow />
    </section>
  );
};

const DrinksRow = () => {
  const { t } = useTranslation();
  const { user } = useGrants();
  const { data: drinks = [], isLoading, error, refetch } = useDrinks();
  const booking = useInsertHistoryEntryMutation(user);
  const available = drinks.filter((drink: Drink) => !drink.deleted && drink.active && drink.type === 'Drink');

  const book = (drink: Drink) =>
    booking.mutate(
      { drinks: [{ ...drink, count: 1 }] },
      {
        onSuccess: () => toast.info(t('home.drinkBooked')),
        onError: (bookingError) => toast.error(t('home.drinkBookError', { error: errorReason(bookingError) })),
      }
    );
  const isBooking = (drink: Drink) =>
    booking.isPending && !!booking.variables?.drinks.some((booked) => booked.id === drink.id);

  if (isLoading) return <Skeleton className="h-14 w-full rounded-xl" />;
  if (error) return <SectionError message={t('home.drinksLoadError')} onRetry={() => refetch()} />;
  if (available.length === 0) return <SectionEmpty message={t('home.noDrinksAvailable')} />;
  return (
    <div className="no-scrollbar -mx-4 flex snap-x scroll-px-4 gap-2 overflow-x-auto px-4 pb-1">
      {available.map((drink: Drink) => (
        <DrinkButton
          key={drink.id}
          drink={drink}
          disabled={booking.isPending}
          pending={isBooking(drink)}
          onClick={() => book(drink)}
        />
      ))}
    </div>
  );
};

const DrinkButton = ({
  drink,
  disabled,
  pending,
  onClick,
}: {
  drink: Drink;
  disabled: boolean;
  /** This drink is being booked. */
  pending: boolean;
  onClick: () => void;
}) => {
  const { t } = useTranslation();
  return (
    <button
      type="button"
      disabled={disabled}
      aria-label={`${t('home.order')}: ${drink.name}`}
      className="flex min-w-44 shrink-0 snap-start items-center gap-3 rounded-xl border bg-card p-2 pr-3 text-left disabled:opacity-60"
      onClick={onClick}
    >
      <Avatar className="size-10">
        <AvatarImage src={drink.imageUrl ?? undefined} />
        <AvatarFallback>
          <Image className="size-4 text-muted-foreground/50" />
        </AvatarFallback>
      </Avatar>
      <span className="min-w-0 flex-1 truncate font-medium">{drink.name}</span>
      {pending ? <Spinner /> : <Plus className="size-4 text-muted-foreground" />}
    </button>
  );
};
