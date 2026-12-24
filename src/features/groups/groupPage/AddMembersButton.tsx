import { Button } from '@/components/ui/button';
import { useDialogs } from '@/contexts/DialogsProvider';
import { Plus } from 'lucide-react';
import { useTranslation } from 'react-i18next';

/** The round button in the corner. The picker leaves out `people`, who are in the group or asked to join. */
export const AddMembersButton = ({ people, onAdd }: { people: GroupUsers[]; onAdd: (users: User[]) => void }) => {
  const { t } = useTranslation();
  const dialogs = useDialogs();

  const pickUsers = async () => {
    const users = await dialogs.selectMultipleUser(people.map((person) => person.user.id));
    if (users) onAdd(users);
  };

  return (
    <div
      className="fixed right-[calc(1.5rem+env(safe-area-inset-right))] z-50"
      style={{ bottom: 'calc(1.5rem + max(var(--tab-bar, 0px), env(safe-area-inset-bottom)))' }}
    >
      <Button
        size="icon"
        aria-label={t('groups.addMembers')}
        className="h-14 w-14 rounded-full bg-primary text-primary-foreground shadow-lg transition-all hover:-translate-y-1 hover:shadow-xl active:translate-y-0 active:shadow-md"
        onClick={pickUsers}
      >
        <Plus className="h-6 w-6" />
      </Button>
    </div>
  );
};
