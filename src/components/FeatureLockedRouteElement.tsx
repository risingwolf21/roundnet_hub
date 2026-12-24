import { AppBar } from '@/components/ui/appbar';
import { Button } from '@/components/ui/button';
import { useGrants } from '@/features/auth/GrantsContext';
import { JoinGroupFirst, useIsInNoGroup } from '@/features/groups/JoinGroupFirst';
import { useGroups } from '@/tanstack/groups';
import { useTranslation } from 'react-i18next';
import { LoadingScreen } from './LoadingScreen';

/** A page whose feature the user doesn't have. Without any group, joining one is what unlocks it. */
const FeatureLockedRouteElement = () => {
  const { isLoading } = useGroups();
  const isInNoGroup = useIsInNoGroup();

  if (isLoading) return <LoadingScreen />;
  return isInNoGroup ? <JoinGroupPage /> : <FeatureLocked />;
};

const JoinGroupPage = () => {
  const { t } = useTranslation();
  const { user } = useGrants();
  return (
    <div className="flex min-h-screen flex-col">
      <AppBar className="!border-b !shadow-sm" title={t('groups.joinFirst.pageTitle')} user={user} />
      <main className="mx-auto w-full max-w-3xl flex-1 p-4">
        <JoinGroupFirst />
      </main>
    </div>
  );
};

const FeatureLocked = () => {
  const { t } = useTranslation();
  return (
    <div className="flex min-h-screen flex-col items-center justify-center px-4 py-8 text-center">
      <h2 className="mb-6 text-5xl font-semibold">{t('errors.featureLocked.title')}</h2>
      <h3 className="mb-1.5 text-3xl font-semibold">{t('errors.featureLocked.subtitle')}</h3>
      <p className="text-muted-foreground mb-6 max-w-sm">{t('errors.featureLocked.description')}</p>
      <Button size="lg" variant="outline" className="rounded-lg text-base">
        <a href="/">{t('errors.featureLocked.home')}</a>
      </Button>
    </div>
  );
};

export default FeatureLockedRouteElement;
