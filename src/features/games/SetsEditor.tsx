import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Item, ItemContent } from '@/components/ui/item';
import { cn } from '@/lib/utils';
import { Plus, Trash2 } from 'lucide-react';
import { createSet, renumber } from './setsForm';

/** Two score inputs per set, with buttons to remove a set and to add one. */
export const SetsEditor = ({
  sets,
  onChange,
  matchId = '',
  itemClassName,
  rowClassName,
}: {
  sets: MatchSet[];
  onChange: (sets: MatchSet[]) => void;
  /** Leave out for a match that isn't saved yet. */
  matchId?: string;
  itemClassName?: string;
  rowClassName?: string;
}) => {
  const changeSet = (id: string, changes: Partial<MatchSet>) =>
    onChange(sets.map((set) => (set.id === id ? { ...set, ...changes } : set)));
  const removeSet = (id: string) => onChange(renumber(sets.filter((set) => set.id !== id)));
  const addSet = () => onChange([...sets, createSet(matchId, sets.length + 1)]);

  return (
    <>
      {sets.map((set) => (
        <div key={set.id} className="border-b">
          <Item className={itemClassName}>
            <ItemContent className={cn('flex flex-row', rowClassName)}>
              <ScoreInput score={set.team_a_score} onChange={(team_a_score) => changeSet(set.id, { team_a_score })} />
              <ScoreInput score={set.team_b_score} onChange={(team_b_score) => changeSet(set.id, { team_b_score })} />
              <div className="flex-shrink">
                <Button variant="ghost" onClick={() => removeSet(set.id)}>
                  <Trash2 />
                </Button>
              </div>
            </ItemContent>
          </Item>
        </div>
      ))}
      <div className="w-full flex justify-center p-2">
        <Button onClick={addSet}>
          <Plus />
        </Button>
      </div>
    </>
  );
};

const ScoreInput = ({ score, onChange }: { score: number; onChange: (score: number) => void }) => (
  <div className="flex-1">
    <Input type="number" value={score.toString()} onChange={(event) => onChange(Number(event.target.value))} />
  </div>
);
