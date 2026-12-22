import { SegmentedControl } from '@/components/list/ListParts';
import { Button } from '@/components/ui/button';
import { InputGroup, InputGroupAddon, InputGroupInput } from '@/components/ui/input-group';
import { Search } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { allMembers, MembersByRole } from './groupMembers';

// Smaller groups fit on the screen without a search.
const SEARCH_FROM_MORE_THAN = 8;

export type MemberView = 'all' | GroupRole;
type ViewOption = { value: MemberView; label: string; count: number };

/** The views to choose from. Trials and requests are only offered when there are some. */
export const useViewOptions = (byRole: MembersByRole, canManage: boolean): ViewOption[] => {
  const { t } = useTranslation();
  const options: ViewOption[] = [
    { value: 'all', label: t('groups.viewAll'), count: allMembers(byRole).length },
    { value: 'admin', label: t('groups.admins'), count: byRole.admin.length },
    { value: 'user', label: t('groups.members'), count: byRole.user.length },
  ];
  if (byRole.trial.length > 0) {
    options.push({ value: 'trial', label: t('groups.trials'), count: byRole.trial.length });
  }
  if (canManage && byRole.joinRequested.length > 0) {
    options.push({ value: 'joinRequested', label: t('groups.requestsTab'), count: byRole.joinRequested.length });
  }
  return options;
};

/** Filter by role, search, and the button that starts and ends selecting members. */
export const MembersToolbar = ({
  viewOptions,
  view,
  onViewChange,
  peopleCount,
  search,
  onSearchChange,
  canSelect,
  isSelecting,
  onSelectingChange,
}: {
  viewOptions: ViewOption[];
  view: MemberView;
  onViewChange: (view: MemberView) => void;
  peopleCount: number;
  search: string;
  onSearchChange: (search: string) => void;
  canSelect: boolean;
  isSelecting: boolean;
  onSelectingChange: (isSelecting: boolean) => void;
}) => {
  const { t } = useTranslation();
  const showSearch = peopleCount > SEARCH_FROM_MORE_THAN;

  return (
    <div className="flex flex-col gap-2">
      <SegmentedControl ariaLabel={t('groups.members')} value={view} onChange={onViewChange} options={viewOptions} />
      {(showSearch || canSelect) && (
        <div className="flex items-center gap-2">
          {showSearch && (
            <InputGroup className="min-w-0 flex-1">
              <InputGroupInput
                type="search"
                value={search}
                onChange={(event) => onSearchChange(event.target.value)}
                placeholder={t('common.searchPlaceholder')}
                aria-label={t('common.searchPlaceholder')}
                className="rounded-full"
              />
              <InputGroupAddon>
                <Search />
              </InputGroupAddon>
            </InputGroup>
          )}
          {canSelect && (
            <Button
              className="ml-auto shrink-0"
              variant={isSelecting ? 'secondary' : 'outline'}
              onClick={() => onSelectingChange(!isSelecting)}
            >
              {isSelecting ? t('common.cancel') : t('groups.select')}
            </Button>
          )}
        </div>
      )}
    </div>
  );
};
