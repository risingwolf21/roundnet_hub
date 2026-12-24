import { InputGroup, InputGroupAddon, InputGroupInput } from '@/components/ui/input-group';
import { Search } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { TeamLogo } from '../components/TeamLogo';
import type { PlannerTeam } from '../useBundesliga';

/** As many hits as fit on a phone without hiding the cards below; the rest needs more typing. */
const MAX_HITS = 8;

/** Search field for a league's teams; the matches appear as a list below it while typing. */
export const TeamSearch = ({
  id,
  teams,
  placeholder,
  onPick,
}: {
  id: string;
  teams: PlannerTeam[];
  placeholder: string;
  onPick: (teamId: string) => void;
}) => {
  const { t } = useTranslation();
  const [query, setQuery] = useState('');
  const searched = query.trim().toLowerCase();
  const hits = teams.filter((team) => team.name.toLowerCase().includes(searched));

  const pick = (team: PlannerTeam) => {
    onPick(team.teamId);
    setQuery('');
  };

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
          onChange={(event) => setQuery(event.target.value)}
        />
      </InputGroup>
      {searched && (
        <ul className="flex flex-col divide-y rounded-lg border" aria-label={placeholder}>
          {hits.length === 0 && (
            <li className="px-3 py-2 text-xs text-muted-foreground">{t('bundesliga.search.noMatch')}</li>
          )}
          {hits.slice(0, MAX_HITS).map((team) => (
            <li key={team.teamId}>
              <TeamHit team={team} onClick={() => pick(team)} />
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
};

const TeamHit = ({ team, onClick }: { team: PlannerTeam; onClick: () => void }) => (
  <button
    type="button"
    className="flex w-full min-w-0 items-center gap-2 px-3 py-2 text-left text-sm hover:bg-muted"
    onClick={onClick}
  >
    <TeamLogo name={team.name} logoUrl={team.logoUrl} className="size-6 shrink-0" letterClassName="text-[10px]" />
    <span className="min-w-0 flex-1 truncate">{team.name}</span>
    {!!team.rgxTotal && <span className="shrink-0 text-xs text-muted-foreground tabular-nums">{team.rgxTotal}</span>}
  </button>
);
