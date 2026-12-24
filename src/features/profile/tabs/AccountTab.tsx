import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Spinner } from '@/components/ui/spinner';
import { useDialogs } from '@/contexts/DialogsProvider';
import { cn } from '@/lib/utils';
import { useUpdateLanguage, useUpdateUserProfile } from '@/tanstack/user';
import { UserWithGroups } from '@/types/supabaseTypes';
import { readFile } from '@/utils';
import { Camera, Image, Trash } from 'lucide-react';
import { type ChangeEvent, lazy, type ReactNode, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { errorReason } from '@/lib/userError';

const CropImageDialog = lazy(() => import('@/components/CropImageDialog'));

type Language = 'de' | 'en';

/** Languages are shown by their own name so everyone can find theirs. */
const LANGUAGES: { value: Language; label: string }[] = [
  { value: 'de', label: 'Deutsch' },
  { value: 'en', label: 'English' },
];

const Section = ({ title, children }: { title: string; children: ReactNode }) => (
  <section className="flex flex-col gap-4 rounded-xl border bg-card p-4">
    <h2 className="text-sm font-semibold">{title}</h2>
    {children}
  </section>
);

/** Picture, names and language of the user. */
export const AccountTab = ({ user }: { user: UserWithGroups }) => {
  const { t, i18n } = useTranslation();
  const [displayName, setDisplayName] = useState(user.displayName);
  const [name, setName] = useState(user.name.split(' ')[0] ?? '');
  const [surname, setSurname] = useState(user.name.split(' ')[1] ?? '');
  const [language, setLanguage] = useState((i18n.resolvedLanguage ?? 'de') as Language);
  const [croppedImage, setCroppedImage] = useState<string | null>(null);
  const [currentUser, setCurrentUser] = useState(user);
  const [loadingSave, setLoadingSave] = useState(false);

  const updateUserMutation = useUpdateUserProfile(user);
  const updateLanguage = useUpdateLanguage(user);

  const submit = async () => {
    try {
      setLoadingSave(true);
      const fullName = `${name} ${surname}`;
      if (fullName.length < 6 || displayName.length < 4) {
        toast.warning(t('profile.account.nameTooShort'));
        return;
      }
      if (fullName.split(' ').length < 2) {
        toast.warning(t('profile.account.nameIncomplete'));
        return;
      }
      const previous = i18n.resolvedLanguage;
      i18n.changeLanguage(language);
      await updateLanguage.mutateAsync(language, { onError: () => i18n.changeLanguage(previous) });

      await updateUserMutation.mutateAsync(
        { displayName, fullName, croppedImage, avatarUrl: currentUser.avatarUrl },
        {
          onSuccess: (data) => {
            toast.success(t('profile.account.updateSuccess'));
            setCurrentUser({ ...currentUser, avatarUrl: data?.avatarUrl ?? null });
            setCroppedImage(null);
          },
          onError: (error) => {
            toast.error(t('profile.account.updateError', { error: errorReason(error) }));
          },
        }
      );
    } finally {
      setLoadingSave(false);
    }
  };

  /** Takes back the new picture first, and only then the saved one. */
  const removeAvatar = () => {
    if (croppedImage) setCroppedImage(null);
    else setCurrentUser({ ...currentUser, avatarUrl: null });
  };

  return (
    <div className="flex flex-col gap-3">
      <Section title={t('profile.account.sectionProfile')}>
        <AvatarField
          imageUrl={croppedImage ?? currentUser.avatarUrl}
          isNew={!!croppedImage}
          onChange={setCroppedImage}
          onRemove={removeAvatar}
        />

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <TextField
            id="multi-step-personal-info-display-name"
            label={t('profile.account.displayName')}
            value={displayName}
            onChange={setDisplayName}
            className="sm:col-span-2"
          />
          <TextField
            id="multi-step-personal-info-first-name"
            label={t('profile.account.firstName')}
            placeholder={t('profile.account.firstNamePlaceholder')}
            value={name}
            onChange={setName}
          />
          <TextField
            id="multi-step-personal-info-last-name"
            label={t('profile.account.lastName')}
            placeholder={t('profile.account.lastNamePlaceholder')}
            value={surname}
            onChange={setSurname}
          />
          <LanguageField value={language} onChange={setLanguage} />
        </div>
        <Button type="submit" className="max-sm:w-full sm:self-end" disabled={loadingSave} onClick={submit}>
          {loadingSave && <Spinner />}
          {t('profile.account.saveChanges')}
        </Button>
      </Section>
    </div>
  );
};

const AvatarField = ({
  imageUrl,
  isNew,
  onChange,
  onRemove,
}: {
  imageUrl: string | null;
  /** The picture was just chosen and is not saved yet. */
  isNew: boolean;
  onChange: (croppedImage: string | null) => void;
  onRemove: () => void;
}) => {
  const { t } = useTranslation();
  const dialogs = useDialogs();
  const fileInput = useRef<HTMLInputElement | null>(null);
  const openPicker = () => fileInput.current?.click();

  const cropChosenFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const input = event.target;
    const file = input.files?.[0];
    // Emptied so that choosing the same file again is noticed.
    input.value = '';
    if (!file?.type.startsWith('image/')) return;
    const imageUrl = (await readFile(file)) as string;
    onChange(await dialogs.open(CropImageDialog, { imageUrl }));
  };

  return (
    <div className="flex items-center gap-4">
      <button
        type="button"
        aria-label={t('profile.account.uploadAvatar')}
        onClick={openPicker}
        className="relative flex size-20 shrink-0 items-center justify-center overflow-hidden rounded-full border border-dashed bg-muted"
      >
        {imageUrl ? (
          <img
            src={imageUrl}
            alt={t(isNew ? 'profile.account.avatarPreview' : 'profile.account.avatar')}
            className="size-full object-cover"
          />
        ) : (
          <Image className="text-muted-foreground" />
        )}
        <span className="absolute inset-x-0 bottom-0 flex justify-center bg-foreground/60 py-0.5 text-background">
          <Camera className="size-3.5" />
        </span>
      </button>
      <div className="flex items-center gap-2">
        <input ref={fileInput} type="file" accept="image/*" className="hidden" onChange={cropChosenFile} />
        <Button type="button" variant="outline" onClick={openPicker}>
          {t('profile.account.uploadAvatar')}
        </Button>
        {imageUrl && (
          <Button
            type="button"
            variant="ghost"
            size="icon-lg"
            aria-label={t('profile.account.removeAvatar')}
            onClick={onRemove}
            className="text-destructive"
          >
            <Trash />
          </Button>
        )}
      </div>
    </div>
  );
};

const TextField = ({
  id,
  label,
  placeholder,
  value,
  onChange,
  className,
}: {
  id: string;
  label: string;
  placeholder?: string;
  value: string;
  onChange: (value: string) => void;
  className?: string;
}) => (
  <div className={cn('flex flex-col items-start gap-2', className)}>
    <Label htmlFor={id}>{label}</Label>
    <Input id={id} placeholder={placeholder} value={value} onChange={(event) => onChange(event.target.value)} />
  </div>
);

const LanguageField = ({ value, onChange }: { value: Language; onChange: (value: Language) => void }) => {
  const { t } = useTranslation();
  return (
    <div className="flex flex-col items-start gap-2 sm:col-span-2">
      <Label htmlFor="multi-step-personal-info-language">{t('profile.account.language')}</Label>
      <Select
        id="multi-step-personal-info-language"
        items={LANGUAGES}
        value={value}
        onValueChange={(chosen) => chosen && onChange(chosen as Language)}
      >
        <SelectTrigger className="w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectGroup>
            {LANGUAGES.map((language) => (
              <SelectItem key={language.value} value={language.value}>
                {language.label}
              </SelectItem>
            ))}
          </SelectGroup>
        </SelectContent>
      </Select>
    </div>
  );
};
