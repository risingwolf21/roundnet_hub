import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { BundesligaLeague } from '../repository';
import { useLeagueView } from '../useBundesliga';
import type { TeamChoice } from './teamChoice';

type Option = { value: string; label: string };

/** Choose a league, then one of its teams, to look at another team than one's own. */
export const TeamPicker = ({
  leagues,
  shown,
  onChoose,
  onBackToMine,
}: {
  leagues: BundesligaLeague[];
  /** The team on screen, preselected here. */
  shown: TeamChoice | null;
  onChoose: (choice: TeamChoice) => void;
  /** Left out when the user's own team is already shown (or they have none). */
  onBackToMine?: () => void;
}) => {
  const { t } = useTranslation();
  const [pickedLeagueId, setPickedLeagueId] = useState<number | null>(null);
  const leagueId = pickedLeagueId ?? shown?.leagueId ?? leagues[0]?.id ?? null;
  const { data: view } = useLeagueView(leagueId);
  const teams = [...(view?.teams ?? [])].sort((a, b) => a.name.localeCompare(b.name));

  return (
    <section className="flex flex-col gap-3 rounded-xl border bg-card p-4">
      <div className="text-sm font-semibold">{t('bundesliga.team.pickTitle')}</div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <PickerSelect
          id="bl-pick-league"
          label={t('bundesliga.league')}
          placeholder={t('bundesliga.selectLeague')}
          options={leagues.map((league) => ({ value: String(league.id), label: league.name }))}
          value={leagueId ? String(leagueId) : ''}
          onSelect={(value) => setPickedLeagueId(Number(value))}
        />
        <PickerSelect
          id="bl-pick-team"
          label={t('bundesliga.team.team')}
          placeholder={t('bundesliga.selectTeam')}
          options={teams.map((team) => ({ value: team.pz_team_id, label: team.name }))}
          value={shown && shown.leagueId === leagueId ? shown.teamId : ''}
          onSelect={(teamId) => leagueId && onChoose({ leagueId, teamId })}
          disabled={!view}
        />
      </div>
      {onBackToMine && (
        <Button variant="ghost" className="self-start" onClick={onBackToMine}>
          {t('bundesliga.team.backToMine')}
        </Button>
      )}
    </section>
  );
};

const PickerSelect = ({
  id,
  label,
  placeholder,
  options,
  value,
  onSelect,
  disabled = false,
}: {
  id: string;
  label: string;
  placeholder: string;
  options: Option[];
  value: string;
  onSelect: (value: string) => void;
  disabled?: boolean;
}) => (
  <div className="flex flex-col gap-1.5">
    <label className="text-xs text-muted-foreground" htmlFor={id}>
      {label}
    </label>
    <Select items={options} value={value} onValueChange={(selected) => selected && onSelect(selected)}>
      <SelectTrigger id={id} className="w-full" disabled={disabled}>
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent>
        {options.map((option) => (
          <SelectItem key={option.value} value={option.value}>
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  </div>
);
