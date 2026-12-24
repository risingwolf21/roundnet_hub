import { visibleColor } from '@/features/groups/groupColor';
import { useGroups } from '@/tanstack/groups';

/** The announcement's groups as coloured dots with their names. */
export const GroupTags = ({ groupIds }: { groupIds: string[] }) => {
  const { data: groups = [] } = useGroups();
  return (
    <>
      {groupIds.map((id) => {
        const group = groups.find((group) => group.id === id);
        if (!group) return null;
        return (
          <span key={id} className="flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
            <span className="size-2 shrink-0 rounded-full" style={{ backgroundColor: visibleColor(group.color) }} />
            <span className="truncate">{group.name}</span>
          </span>
        );
      })}
    </>
  );
};
