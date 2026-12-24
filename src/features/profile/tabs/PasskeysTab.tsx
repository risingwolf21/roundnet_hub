import { ListError, ListSkeleton } from '@/components/list/ListParts';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import { useDialogs } from '@/contexts/DialogsProvider';
import { FormSection } from '@/features/events/dialogs/EventFormParts';
import { Passkey, supportsPasskeys } from '@/repository/PasskeyRepository';
import { useAddPasskey, useOwnPasskeys, useRemovePasskey } from '@/tanstack/passkeys';
import { FingerprintPattern, Plus, Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';

/** The account's passkeys: see, add and remove them. */
export const PasskeysTab = ({ userId }: { userId: string }) => (
  <div className="flex flex-col gap-4">
    <PasskeyList userId={userId} />
    <AddPasskeyCard />
  </div>
);

const PasskeyList = ({ userId }: { userId: string }) => {
  const { t } = useTranslation();
  const { data: passkeys, isPending, isError, refetch } = useOwnPasskeys(userId);

  if (isPending) return <ListSkeleton rows={1} />;
  if (isError && !passkeys) {
    return (
      <ListError title={t('profile.passkeys.loadError')} retryLabel={t('common.retry')} onRetry={() => refetch()} />
    );
  }
  if (passkeys.length === 0) return null;
  return (
    <ul className="flex flex-col divide-y overflow-hidden rounded-xl border bg-card">
      {passkeys.map((passkey) => (
        <PasskeyRow key={passkey.id} passkey={passkey} />
      ))}
    </ul>
  );
};

const PasskeyRow = ({ passkey }: { passkey: Passkey }) => {
  const { t, i18n } = useTranslation();
  const dialogs = useDialogs();
  const removePasskey = useRemovePasskey();

  const name = passkey.friendly_name || t('profile.passkeys.unnamed');
  const formatDate = (date: string) =>
    new Intl.DateTimeFormat(i18n.resolvedLanguage, { dateStyle: 'medium' }).format(new Date(date));

  const confirmRemove = async () => {
    const confirmed = await dialogs.confirm(t('profile.passkeys.removeTitle'), {
      message: t('profile.passkeys.removeMessage', { name }),
      okText: t('profile.passkeys.remove'),
      destructive: true,
    });
    if (!confirmed) return;
    // A failure already shows a toast (queryClient).
    removePasskey.mutateAsync(passkey.id).then(
      () => toast.success(t('profile.passkeys.removed')),
      () => undefined
    );
  };

  return (
    <li className="flex items-center gap-3 py-3 pr-2 pl-4">
      <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
        <FingerprintPattern className="size-4" />
      </span>
      <div className="flex min-w-0 flex-1 flex-col">
        <span className="truncate text-sm font-medium">{name}</span>
        <span className="text-xs text-muted-foreground">
          {t('profile.passkeys.createdOn', { date: formatDate(passkey.created_at) })}
          {' · '}
          {passkey.last_used_at
            ? t('profile.passkeys.lastUsedOn', { date: formatDate(passkey.last_used_at) })
            : t('profile.passkeys.neverUsed')}
        </span>
      </div>
      <Button
        variant="ghost"
        size="icon-lg"
        aria-label={t('profile.passkeys.removeNamed', { name })}
        disabled={removePasskey.isPending}
        onClick={confirmRemove}
      >
        {removePasskey.isPending ? <Spinner /> : <Trash2 />}
      </Button>
    </li>
  );
};

const AddPasskeyCard = () => {
  const { t } = useTranslation();
  const addPasskey = useAddPasskey();

  const add = () =>
    // A failure already shows a toast (queryClient).
    addPasskey.mutateAsync().then(
      (isAdded) => {
        if (isAdded) toast.success(t('profile.passkeys.added'));
      },
      () => undefined
    );

  return (
    <FormSection icon={FingerprintPattern} title={t('profile.passkeys.cardTitle')}>
      <p className="text-sm text-muted-foreground">{t('profile.passkeys.explanation')}</p>
      {supportsPasskeys() ? (
        <Button className="w-full" disabled={addPasskey.isPending} onClick={add}>
          {addPasskey.isPending ? <Spinner /> : <Plus />}
          {t('profile.passkeys.add')}
        </Button>
      ) : (
        <p className="text-sm font-medium">{t('profile.passkeys.unsupported')}</p>
      )}
    </FormSection>
  );
};
