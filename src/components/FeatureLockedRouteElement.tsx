import { Button } from '@/components/ui/button';
import { useTranslation } from 'react-i18next';

const FeatureLockedRouteElement = () => {
  const { t } = useTranslation();
  return (
    <div className='flex min-h-screen flex-col items-center justify-center px-4 py-8 text-center'>
      <h2 className='mb-6 text-5xl font-semibold'>{t('errors.featureLocked.title')}</h2>
      <h3 className='mb-1.5 text-3xl font-semibold'>{t('errors.featureLocked.subtitle')}</h3>
      <p className='text-muted-foreground mb-6 max-w-sm'>
        {t('errors.featureLocked.description')}
      </p>
      <Button size='lg' variant='outline' className='rounded-lg text-base'>
        <a href='/'>{t('errors.featureLocked.home')}</a>
      </Button>
    </div>
  )
}

export default FeatureLockedRouteElement;
