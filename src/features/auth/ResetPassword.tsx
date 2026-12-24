import { useEffect, useState } from 'react';

import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Spinner } from '@/components/ui/spinner';
import { TENANT_LOGO } from '@/utils';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { NewPasswordForm } from './resetPassword/NewPasswordForm';
import { openRecoverySession } from './resetPassword/openRecoverySession';

type Phase = 'verifying' | 'ready' | 'invalid' | 'done';

/** Landing page for the password-recovery email link: signs in with the link, then asks for a new password. */
const ResetPassword = () => {
  const navigate = useNavigate();
  const { t } = useTranslation();
  const [phase, setPhase] = useState<Phase>('verifying');
  const [linkProblem, setLinkProblem] = useState<string | null>(null);

  useEffect(() => {
    openRecoverySession().then((problem) => {
      setLinkProblem(problem);
      setPhase(problem === null ? 'ready' : 'invalid');
    });
  }, []);

  return (
    <Card className="z-1 w-full border-none shadow-md sm:max-w-lg">
      <CardHeader className="gap-6">
        <div className="flex justify-center gap-2.5">
          <img src={TENANT_LOGO} className="max-w-32 max-h-32 object-cover" alt="" />
        </div>
        <CardTitle className="text-2xl">{t('auth.reset.title')}</CardTitle>
      </CardHeader>
      <CardContent>
        {phase === 'verifying' && (
          <div className="flex items-center justify-center gap-2 py-8 text-muted-foreground">
            <Spinner /> {t('auth.reset.verifying')}
          </div>
        )}

        {phase === 'invalid' && (
          <div className="flex flex-col gap-4">
            <p className="text-sm text-red-500">{linkProblem}</p>
            <Button className="w-full" onClick={() => navigate('/auth/forgot-password')}>
              {t('auth.reset.requestNewLink')}
            </Button>
          </div>
        )}

        {phase === 'ready' && <NewPasswordForm onDone={() => setPhase('done')} />}

        {phase === 'done' && (
          <div className="flex flex-col gap-4 text-center">
            <p className="text-sm">{t('auth.reset.done')}</p>
            <Button className="w-full" onClick={() => navigate('/')}>
              {t('auth.reset.toApp')}
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
};

export default ResetPassword;
