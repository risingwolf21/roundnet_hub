import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { InputGroup, InputGroupAddon, InputGroupInput } from '@/components/ui/input-group';
import { Label } from '@/components/ui/label';
import { StartLevelSelect } from '@/features/games/StartLevelSelect';
import { EyeIcon, EyeOffIcon } from 'lucide-react';
import { type ReactNode, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { SignUpValues } from './signUpAccount';

type Props = {
  values: SignUpValues;
  onChange: (changes: Partial<SignUpValues>) => void;
};

export const SignUpFields = ({ values, onChange }: Props) => {
  const { t } = useTranslation();
  // One switch for both password fields.
  const [hidePassword, setHidePassword] = useState(true);
  const toggleHidePassword = () => setHidePassword(!hidePassword);

  return (
    <>
      <LabeledField id="email" label={t('auth.email')}>
        <Input
          id="email"
          type="email"
          placeholder="m@example.com"
          required
          value={values.email}
          onChange={(event) => onChange({ email: event.target.value })}
        />
      </LabeledField>
      <LabeledField id="name" label={t('profile.account.firstName')}>
        <Input id="name" required value={values.name} onChange={(event) => onChange({ name: event.target.value })} />
      </LabeledField>
      <LabeledField id="surname" label={t('profile.account.lastName')}>
        <Input
          id="surname"
          required
          value={values.surname}
          onChange={(event) => onChange({ surname: event.target.value })}
        />
      </LabeledField>
      <LabeledField id="rgId" label={t('auth.signup.rgIdLabel')} hint={t('auth.signup.rgIdHint')}>
        <Input
          id="rgId"
          autoCapitalize="characters"
          autoComplete="off"
          placeholder={t('profile.playerzone.rgIdPlaceholder')}
          value={values.rgId}
          onChange={(event) => onChange({ rgId: event.target.value })}
          aria-describedby="rgId-hint"
        />
      </LabeledField>
      {values.rgId.trim() === '' && (
        <LabeledField id="startLevel" label={t('auth.signup.startLevelLabel')} hint={t('auth.signup.startLevelHint')}>
          <StartLevelSelect
            id="startLevel"
            value={values.startLevel}
            onChange={(startLevel) => onChange({ startLevel })}
            describedBy="startLevel-hint"
          />
        </LabeledField>
      )}
      <LabeledField id="password" label={t('auth.password')}>
        <PasswordInput
          id="password"
          value={values.password}
          onChange={(password) => onChange({ password })}
          hidden={hidePassword}
          onToggleHidden={toggleHidePassword}
        />
      </LabeledField>
      <LabeledField id="repeat-password" label={t('auth.repeatPassword')}>
        <PasswordInput
          id="repeat-password"
          value={values.repeatPassword}
          onChange={(repeatPassword) => onChange({ repeatPassword })}
          hidden={hidePassword}
          onToggleHidden={toggleHidePassword}
        />
      </LabeledField>
    </>
  );
};

type LabeledFieldProps = { id: string; label: string; hint?: string; children: ReactNode };

const LabeledField = ({ id, label, hint, children }: LabeledFieldProps) => (
  <div className="grid gap-2">
    <Label htmlFor={id}>{label}</Label>
    {children}
    {hint && (
      <p id={`${id}-hint`} className="text-xs text-muted-foreground">
        {hint}
      </p>
    )}
  </div>
);

type PasswordInputProps = {
  id: string;
  value: string;
  onChange: (value: string) => void;
  hidden: boolean;
  onToggleHidden: () => void;
};

const PasswordInput = ({ id, value, onChange, hidden, onToggleHidden }: PasswordInputProps) => (
  <InputGroup>
    <InputGroupInput
      type={hidden ? 'password' : 'text'}
      id={id}
      required
      value={value}
      onChange={(event) => onChange(event.target.value)}
    />
    <InputGroupAddon align="inline-end">
      <Button variant="ghost" size="icon" onClick={onToggleHidden}>
        {hidden ? <EyeOffIcon /> : <EyeIcon />}
      </Button>
    </InputGroupAddon>
  </InputGroup>
);
