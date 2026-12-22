import { AppBar } from '@/components/ui/appbar';
import { Button } from '@/components/ui/button';
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty';
import { useGrants } from '@/features/auth/GrantsContext';
import { useIsWide } from '@/hooks/use-mobile';
import { CircleAlert } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';

/** Shown when the event can't be loaded, e.g. because it was deleted. */
export const EventInformationError = () => {
  const { t } = useTranslation();
  const isWide = useIsWide();
  const { user } = useGrants();
  const navigate = useNavigate();

  return (
    <div className="flex flex-col h-full w-full bg-background text-foreground overscroll-none min-h-0">
      <div className="shrink-0 bg-background relative z-10">
        <AppBar
          className="!border-b !shadow-sm"
          title={t('events.information.errorTitle')}
          primaryAction={isWide ? null : 'back'}
          user={user}
        />
      </div>

      <main className="flex-1 relative flex flex-col min-h-0 overflow-hidden">
        <Empty className="border border-dashed">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <CircleAlert />
            </EmptyMedia>
            <EmptyTitle>{t('events.information.notLoaded')}</EmptyTitle>
            <EmptyDescription>{t('events.information.notLoadedDescription')}</EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button variant="outline" size="sm" onClick={() => navigate('/training/list')}>
              {t('events.information.backToOverview')}
            </Button>
          </EmptyContent>
        </Empty>
      </main>
    </div>
  );
};
