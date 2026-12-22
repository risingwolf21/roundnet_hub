import { SegmentedControl } from '@/components/list/ListParts';
import { Settings2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { FormSection, Stepper, ToggleRow } from '../EventFormParts';
import { canBeOpponents, Settings } from './drawSettings';
import { PairPicker } from './PairPicker';
import { RosterPlayer } from './roster';

/** The rules for drawing a round, each with its own switch. */
export const RulesSection = ({
  settings,
  onChange,
  activePlayers,
  drawnMatchCount,
  nameOf,
}: {
  settings: Settings;
  onChange: (changes: Partial<Settings>) => void;
  activePlayers: RosterPlayer[];
  drawnMatchCount: number;
  nameOf: (id: string) => string;
}) => {
  const { t } = useTranslation();
  // A player has at most one fixed opponent and is in at most one fixed team; new teams only take players without either.
  const opponentIds = new Set(settings.opponents.flat());
  const teamedIds = new Set(settings.fixedTeams.flat());
  const withoutOpponent = activePlayers.filter(({ id }) => !opponentIds.has(id));
  const withoutTeamAndOpponent = withoutOpponent.filter(({ id }) => !teamedIds.has(id));

  return (
    <FormSection icon={Settings2} title={t('events.constellations.rules')}>
      <ToggleRow
        id="constellations-sat-out"
        title={t('events.constellations.satOutMustPlay')}
        description={t('events.constellations.satOutMustPlayHint')}
        checked={settings.satOutMustPlay}
        onCheckedChange={(satOutMustPlay) => onChange({ satOutMustPlay })}
      />
      <ToggleRow
        id="constellations-gender"
        title={t('events.constellations.genderRule')}
        description={t('events.constellations.genderRuleHint')}
        checked={settings.genderRule}
        onCheckedChange={(genderRule) => onChange({ genderRule })}
      >
        <SegmentedControl<Settings['genderMode']>
          ariaLabel={t('events.constellations.genderRule')}
          value={settings.genderMode}
          onChange={(genderMode) => onChange({ genderMode })}
          options={[
            { value: 'mixed', label: t('events.constellations.genderMixed') },
            { value: 'separate', label: t('events.constellations.genderSeparate') },
          ]}
        />
      </ToggleRow>
      <ToggleRow
        id="constellations-court-limit"
        title={t('events.constellations.courtLimit')}
        description={t('events.constellations.courtLimitHint')}
        checked={settings.courtLimitOn}
        // Switching it on starts with the number of nets in use right now.
        onCheckedChange={(courtLimitOn) =>
          onChange(courtLimitOn ? { courtLimitOn, maxCourts: Math.max(1, drawnMatchCount) } : { courtLimitOn })
        }
      >
        <Stepper
          label={t('events.constellations.courts')}
          min={1}
          value={settings.maxCourts}
          onChange={(maxCourts) => onChange({ maxCourts })}
        />
      </ToggleRow>
      <ToggleRow
        id="constellations-unrated"
        title={t('events.constellations.unrated')}
        description={t('events.constellations.unratedHint')}
        checked={settings.unrated}
        onCheckedChange={(unrated) => onChange({ unrated })}
      />
      <ToggleRow
        id="constellations-fixed-teams"
        title={t('events.constellations.fixedTeams')}
        description={t('events.constellations.fixedTeamsHint', { count: settings.fixedTeams.length })}
        checked={settings.fixedTeamsOn}
        onCheckedChange={(fixedTeamsOn) => onChange({ fixedTeamsOn })}
      >
        <PairPicker
          pairs={settings.fixedTeams}
          candidates={withoutTeamAndOpponent}
          nameOf={nameOf}
          labels={{
            player: 'events.constellations.teamPlayer',
            add: 'events.constellations.addTeam',
            remove: 'events.constellations.removeTeam',
          }}
          onChange={(fixedTeams) => onChange({ fixedTeams })}
        />
      </ToggleRow>
      <ToggleRow
        id="constellations-opponents"
        title={t('events.constellations.opponents')}
        description={t('events.constellations.opponentsHint', { count: settings.opponents.length })}
        checked={settings.opponentsOn}
        onCheckedChange={(opponentsOn) => onChange({ opponentsOn })}
      >
        <PairPicker
          pairs={settings.opponents}
          candidates={withoutOpponent}
          canPair={(a, b) => canBeOpponents(a, b, settings.fixedTeams)}
          nameOf={nameOf}
          labels={{
            player: 'events.constellations.opponentPlayer',
            add: 'events.constellations.addOpponents',
            remove: 'events.constellations.removeOpponents',
          }}
          onChange={(opponents) => onChange({ opponents })}
        />
      </ToggleRow>
    </FormSection>
  );
};
