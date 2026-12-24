import { ListError, ListSectionHeader, ListSkeleton } from '@/components/list/ListParts';
import { Button } from '@/components/ui/button';
import { DialogFooter } from '@/components/ui/dialog';
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty';
import { ItemDescription } from '@/components/ui/item';
import { DialogProps } from '@/contexts/DialogsProvider';
import { useGrants } from '@/features/auth/GrantsContext';
import { useSelectableUsers } from '@/tanstack/user';
import { SearchX, Users } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { EmailLine, PersonRow } from './picker/PersonRow';
import { PickerDialog } from './picker/PickerDialog';
import { type Guest, matchingGuests, userName, usersByLetter } from './picker/searchPeople';

type BasePayload = {
  usersToFilter: string[];
  /** When set, only these users can be picked (e.g. the members of a group). */
  onlyUsers?: string[];
  option: 'single' | 'multiple';
  /** Players without an app account (e.g. guests in constellations), listed in their own section; picked ones come back as `{ id, name }`. */
  guests?: Guest[];
};

type SearchAndSelectUserDialogProps = DialogProps<BasePayload, User[] | User | null>;

const NO_GUESTS: Guest[] = [];

const SearchAndSelectUserDialog = ({
  open,
  onClose,
  payload: { usersToFilter, onlyUsers, option, guests = NO_GUESTS },
}: SearchAndSelectUserDialogProps) => {
  const { t, i18n } = useTranslation();
  const { hasPerm } = useGrants();
  const multiple = option === 'multiple';
  // E-mail addresses are private; only user managers need them to tell people with the same name apart.
  const canSeeEmail = hasPerm('users.manage');

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [search, setSearch] = useState('');
  const { data: users = [], isLoading, isError, refetch } = useSelectableUsers(usersToFilter, onlyUsers);

  const language = i18n.resolvedLanguage;
  const letters = useMemo(() => usersByLetter(users, search, language), [users, search, language]);
  const shownGuests = useMemo(() => matchingGuests(guests, search, language), [guests, search, language]);

  const toggle = (id: string) =>
    setSelectedIds((current) =>
      current.includes(id) ? current.filter((selectedId) => selectedId !== id) : [...current, id]
    );
  const pick = (person: User | Guest) => (multiple ? toggle(person.id) : onClose(person as User));
  const closeWithSelected = () =>
    onClose([...users, ...(guests as User[])].filter((person) => selectedIds.includes(person.id)));

  const list = () => {
    if (isLoading) return <ListSkeleton rows={6} />;
    if (isError) {
      return (
        <ListError
          title={t('search.loadError')}
          description={t('search.loadErrorDescription')}
          retryLabel={t('challenge.list.retry')}
          onRetry={() => refetch()}
        />
      );
    }
    if (users.length === 0 && guests.length === 0) return <NoUsers />;
    if (letters.length === 0 && shownGuests.length === 0) return <NoResults onClear={() => setSearch('')} />;
    return (
      <>
        {letters.map(([letter, usersOfLetter]) => (
          <section key={letter} className="flex flex-col gap-2">
            <ListSectionHeader title={letter} count={usersOfLetter.length} />
            {usersOfLetter.map((user) => (
              <PersonRow
                key={user.id}
                name={userName(user)}
                avatarUrl={user.avatarUrl}
                description={canSeeEmail && user.email && <EmailLine email={user.email} />}
                multiple={multiple}
                selected={selectedIds.includes(user.id)}
                onPick={() => pick(user)}
              />
            ))}
          </section>
        ))}
        {shownGuests.length > 0 && (
          <section className="flex flex-col gap-2">
            <ListSectionHeader title={t('search.picker.guests')} count={shownGuests.length} />
            {shownGuests.map((guest) => (
              <PersonRow
                key={guest.id}
                name={guest.name}
                description={<ItemDescription>{t('search.picker.guest')}</ItemDescription>}
                multiple={multiple}
                selected={selectedIds.includes(guest.id)}
                onPick={() => pick(guest)}
              />
            ))}
          </section>
        )}
      </>
    );
  };

  return (
    <PickerDialog
      open={open}
      onCancel={() => onClose(null)}
      title={t(multiple ? 'search.picker.titleMultiple' : 'search.picker.title')}
      search={search}
      onSearch={setSearch}
      searchPlaceholder={t('search.placeholder')}
      footer={multiple && <AddSelectedFooter count={selectedIds.length} onAdd={closeWithSelected} />}
    >
      {list()}
    </PickerDialog>
  );
};

export default SearchAndSelectUserDialog;

const NoUsers = () => {
  const { t } = useTranslation();
  return (
    <Empty className="mt-12">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <Users />
        </EmptyMedia>
        <EmptyTitle>{t('search.noUsers')}</EmptyTitle>
        <EmptyDescription>{t('search.picker.noUsersDescription')}</EmptyDescription>
      </EmptyHeader>
    </Empty>
  );
};

const NoResults = ({ onClear }: { onClear: () => void }) => {
  const { t } = useTranslation();
  return (
    <Empty className="mt-8">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <SearchX />
        </EmptyMedia>
        <EmptyTitle>{t('search.noResults')}</EmptyTitle>
        <EmptyDescription>{t('search.noResultsDescription')}</EmptyDescription>
      </EmptyHeader>
      <Button variant="outline" onClick={onClear}>
        {t('search.clear')}
      </Button>
    </Empty>
  );
};

const AddSelectedFooter = ({ count, onAdd }: { count: number; onAdd: () => void }) => {
  const { t } = useTranslation();
  return (
    <DialogFooter variant="fullscreen">
      <Button className="w-full" disabled={count === 0} onClick={onAdd}>
        {count === 0 ? t('search.picker.selectSome') : t('search.picker.addCount', { count })}
      </Button>
    </DialogFooter>
  );
};
