import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { InputGroup, InputGroupAddon, InputGroupInput } from '@/components/ui/input-group';
import { Search } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { PlannerTeam } from '../useBundesliga';

const MAX_HITS = 8;

/** Search field for a league's teams; the matches appear as a list below it while typing. */
export function TeamSearch({
  id,
  teams,
  placeholder,
  onPick,
}: {
  id: string;
  teams: PlannerTeam[];
  placeholder: string;
  onPick: (teamId: string) => void;
}) {
  const { t } = useTranslation();
  const [query, setQuery] = useState('');
  const q = query.trim().toLowerCase();
  const hits = q ? teams.filter((tm) => tm.name.toLowerCase().includes(q)) : [];

  return (
    <div className="flex flex-col gap-1.5">
      <InputGroup className="h-10">
        <InputGroupAddon>
          <Search />
        </InputGroupAddon>
        <InputGroupInput
          id={id}
          type="search"
          value={query}
          placeholder={placeholder}
          autoComplete="off"
          onChange={(e) => setQuery(e.target.value)}
        />
      </InputGroup>
      {q && (
        <ul className="flex flex-col divide-y rounded-lg border" aria-label={placeholder}>
          {hits.length === 0 && (
            <li className="px-3 py-2 text-xs text-muted-foreground">{t('bundesliga.search.noMatch')}</li>
          )}
          {hits.slice(0, MAX_HITS).map((tm) => (
            <li key={tm.teamId}>
              <button
                type="button"
                className="flex w-full min-w-0 items-center gap-2 px-3 py-2 text-left text-sm hover:bg-muted"
                onClick={() => {
                  onPick(tm.teamId);
                  setQuery('');
                }}
              >
                <Avatar className="size-6 shrink-0">
                  {tm.logoUrl ? <AvatarImage src={tm.logoUrl} alt="" /> : null}
                  <AvatarFallback className="text-[10px]">{tm.name.slice(0, 2)}</AvatarFallback>
                </Avatar>
                <span className="min-w-0 flex-1 truncate">{tm.name}</span>
                {tm.rgxTotal ? (
                  <span className="shrink-0 text-xs text-muted-foreground tabular-nums">{tm.rgxTotal}</span>
                ) : null}
              </button>
            </li>
          ))}
          {hits.length > MAX_HITS && (
            <li className="px-3 py-2 text-xs text-muted-foreground">
              {t('bundesliga.search.more', { count: hits.length - MAX_HITS })}
            </li>
          )}
        </ul>
      )}
    </div>
  );
}
