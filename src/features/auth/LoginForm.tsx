import { NETWORK_FAILURES } from '@/lib/sentryEvent';
import { supabase } from '@/lib/supabase';
import { FormEvent, useState } from 'react';

import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { InputGroup, InputGroupAddon, InputGroupInput } from '@/components/ui/input-group';
import { Label } from '@/components/ui/label';
import { BRANDING, TENANT_LOGO } from '@/utils';
import { Separator } from '@base-ui/react';
import { captureException } from '@sentry/react';
import { EyeIcon, EyeOffIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { PasskeyLogin } from './PasskeyLogin';

const LoginForm = () => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [hidePassword, setHidePassword] = useState(true);

  const { t } = useTranslation();

  const navigate = useNavigate();

  const signIn = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setIsLoading(true);
    if (email && password) {
      const result = await supabase.auth.signInWithPassword({
        email: email,
        password: password,
      });
      if (result.error || !result.data.session) {
        setError(t('auth.login.failed'));
        const authError = result.error;
        const isNetworkFailure = !!authError && NETWORK_FAILURES.some((failure) => failure.test(authError.message));
        if (authError && authError.code !== 'invalid_credentials' && !isNetworkFailure)
          captureException(new Error('Could not sign in user.'), (scope) => {
            scope.clear();
            scope.setTag('error_code', authError.code ?? 'unknown');
            scope.setExtra('email', email);
            scope.setExtra('error', { code: authError.code, status: authError.status, message: authError.message });
            return scope;
          });
      }
      if (result.data.session) {
        await supabase.auth.setSession(result.data.session);
      }
      setIsLoading(false);
    }
  };

  return (
    <Card className="z-1 w-full border-none shadow-md sm:max-w-lg">
      <CardHeader className="gap-6">
        <div className={'flex justify-center gap-2.5'}>
          <img src={TENANT_LOGO} className="max-w-32 max-h-32 object-cover" />
        </div>
        <div>
          <CardTitle className="text-2xl">
            {t('auth.login.titleFor')} <strong>{BRANDING.title}</strong>
          </CardTitle>
        </div>
      </CardHeader>
      <CardContent>
        <form onSubmit={signIn}>
          <div className="flex flex-col gap-6">
            <div className="grid gap-2">
              <Label htmlFor="email">{t('auth.email')}</Label>
              <Input
                id="email"
                type="email"
                placeholder="m@example.com"
                required
                value={email}
                onChange={(event) => setEmail(event.target.value)}
              />
            </div>
            <div className="grid gap-2">
              <div className="flex items-center">
                <Label htmlFor="password">{t('auth.password')}</Label>
                <a
                  href="#"
                  className="ml-auto inline-block text-sm underline-offset-4 hover:underline"
                  onClick={() => navigate('/auth/forgot-password')}
                >
                  {t('auth.login.forgotPassword')}
                </a>
              </div>
              <InputGroup>
                <InputGroupInput
                  id="password"
                  type={hidePassword ? 'password' : 'text'}
                  placeholder="******"
                  required
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                />
                <InputGroupAddon align="inline-end">
                  <Button variant="ghost" size="icon" onClick={() => setHidePassword(!hidePassword)}>
                    {hidePassword ? <EyeOffIcon /> : <EyeIcon />}
                  </Button>
                </InputGroupAddon>
              </InputGroup>
            </div>
            {error && <p className="text-sm text-red-500">{error}</p>}
            <Button type="submit" className="w-full" disabled={isLoading}>
              {isLoading ? t('auth.login.submitting') : t('auth.login.submit')}
            </Button>
          </div>
          <PasskeyLogin />
          <div className="mt-4 text-center text-sm">
            <a href="#" className="underline underline-offset-4" onClick={() => navigate('/auth/signup')}>
              {t('auth.login.noAccount')}{' '}
            </a>
          </div>
        </form>
        <Separator className={'my-4'} />
        <div className="flex justify-center">{t('auth.version', { version: APP_VERSION })}</div>
      </CardContent>
    </Card>
  );
};
export default LoginForm;
