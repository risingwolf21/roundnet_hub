import { useTranslation } from 'react-i18next';
import { XCircle } from 'lucide-react';
import { TeamLogo } from '../components/TeamLogo';
import type { LineupIssue } from '../lineup';
import type { Quota } from '../quota';
import { BOARDS, type Lineup, type Opponent, type Player } from '../types';
import { BoardCard } from './BoardCard';
import { QuotaSummary } from './QuotaSummary';

/** Our lineup against one opponent: the 70 % rules, a card per board, then the issues that concern several boards. */
export const EncounterEditor = ({
  opponent,
  myPlayers,
  lineup,
  issues,
  quotas,
  onChange,
}: {
  opponent: Opponent;
  myPlayers: Player[];
  lineup: Lineup;
  issues: LineupIssue[];
  quotas: Quota[];
  onChange: (lineup: Lineup) => void;
}) => {
  const { t } = useTranslation();
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-2">
        <TeamLogo name={opponent.name} logoUrl={opponent.logoUrl} alt={opponent.name} className="size-6" />
        <span className="text-sm text-muted-foreground">{t('bundesliga.versus')}</span>
        <span className="font-semibold">{opponent.name}</span>
      </div>
      <QuotaSummary quotas={quotas} />
      {BOARDS.map((board) => (
        <BoardCard
          key={board.id}
          board={board}
          players={myPlayers}
          lineup={lineup}
          issues={issues.filter((issue) => issue.board === board.id)}
          onChange={onChange}
        />
      ))}
      <CrossBoardIssues issues={issues.filter((issue) => issue.board === null)} />
    </div>
  );
};

/** Issues of no single board: a player set for two boards of the same block. */
const CrossBoardIssues = ({ issues }: { issues: LineupIssue[] }) => {
  const { t } = useTranslation();
  if (issues.length === 0) return null;
  return (
    <div className="flex flex-col gap-1 rounded-md border border-destructive/50 bg-destructive/5 p-3">
      {issues.map((issue) => (
        <p key={issue.message} className="flex items-start gap-1 text-xs text-destructive">
          <XCircle className="size-3.5 mt-0.5 shrink-0" />
          {t('bundesliga.issuePrefixed', { team: t('bundesliga.we'), message: issue.message })}
        </p>
      ))}
    </div>
  );
};
