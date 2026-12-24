import { PullToRefresh } from '@/components/PullToRefresh';
import { AppBar } from '@/components/ui/appbar';
import { useGrants } from '@/features/auth/GrantsContext';
import { ReactNode } from 'react';

/** App bar, pull to refresh and the scrolling content of both group screens. `footer` floats above the content. */
export const GroupPageFrame = ({
  title,
  hasBackButton = true,
  appBarActions,
  onRefresh,
  footer,
  footerCoversContent = false,
  children,
}: {
  title: string;
  hasBackButton?: boolean;
  appBarActions?: ReactNode;
  onRefresh: () => void;
  footer?: ReactNode;
  footerCoversContent?: boolean;
  children: ReactNode;
}) => {
  const { user } = useGrants();

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <AppBar
        className="!border-b !shadow-sm"
        primaryAction={hasBackButton ? 'back' : null}
        user={user}
        title={title}
        actions={appBarActions}
      />
      <main className="size-full flex-1 overflow-y-auto pb-safe-bottom">
        <PullToRefresh onRefresh={onRefresh}>
          <div
            className="flex flex-col gap-3 p-4"
            style={{ paddingBottom: footerCoversContent ? 'calc(6rem + env(safe-area-inset-bottom))' : undefined }}
          >
            {children}
          </div>
        </PullToRefresh>
        {footer}
      </main>
    </div>
  );
};
