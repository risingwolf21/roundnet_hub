import { ListError } from '@/components/list/ListParts';
import { AppBar } from '@/components/ui/appbar';
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty';
import { Skeleton } from '@/components/ui/skeleton';
import { useGrants } from '@/features/auth/GrantsContext';
import { cn } from '@/lib/utils';
import { LucideIcon } from 'lucide-react';
import { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

/**
 * App bar and the states around one item, order or group order. Shows `children` once they are found; the page passes
 * nothing while there is nothing to show.
 */
export const ShopDetailFrame = ({
  title,
  backPath,
  appBarActions,
  isLoading,
  skeletonClassName = 'h-48',
  widthClassName = 'max-w-2xl',
  error,
  onRetry,
  notFound: { icon: NotFoundIcon, ...notFound },
  children,
}: {
  title: string;
  backPath: string;
  appBarActions?: ReactNode;
  isLoading: boolean;
  skeletonClassName?: string;
  /** The width of the page, for the skeleton. */
  widthClassName?: string;
  error: Error | null;
  onRetry: () => void;
  notFound: { icon: LucideIcon; title: string; description: string };
  children: ReactNode;
}) => {
  const { t } = useTranslation();
  const { user } = useGrants();

  return (
    <div>
      <AppBar
        className="!border-b !shadow-sm"
        title={title}
        primaryAction="back"
        navigateBackPath={backPath}
        user={user}
        actions={appBarActions}
      />
      {isLoading && (
        <div className={cn('mx-auto p-3', widthClassName)}>
          <Skeleton className={cn('w-full rounded-xl', skeletonClassName)} />
        </div>
      )}
      {!isLoading && error && (
        <div className="p-3">
          <ListError
            title={t('shop.loadError')}
            description={error.message}
            retryLabel={t('challenge.list.retry')}
            onRetry={onRetry}
          />
        </div>
      )}
      {!isLoading && !error && !children && (
        <Empty className="mt-12">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <NotFoundIcon />
            </EmptyMedia>
            <EmptyTitle>{notFound.title}</EmptyTitle>
            <EmptyDescription>{notFound.description}</EmptyDescription>
          </EmptyHeader>
        </Empty>
      )}
      {!isLoading && children}
    </div>
  );
};
