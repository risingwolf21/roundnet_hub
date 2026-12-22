import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { ChevronDown } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { gamesOfPlayer } from '../lineup';
import type { BundesligaTeam, PublishedLineup as Published } from '../repository';
import { BOARDS, boardDef, type Block } from '../types';

const OpponentLine = ({ team }: { team: BundesligaTeam }) => {
  const { t } = useTranslation();
  return (
    <div className="flex min-w-0 items-center gap-2 text-sm font-semibold">
      <Avatar className="size-5 shrink-0">
        {team.logo_url ? <AvatarImage src={team.logo_url} alt="" /> : null}
        <AvatarFallback className="text-[9px]">{team.name.slice(0, 2)}</AvatarFallback>
      </Avatar>
      <span className="truncate">{t('bundesliga.lineup.versus', { name: team.name })}</span>
    </div>
  );
};

/**
 * The captain's published lineup inside the next match day: my games (board, partner, block) per
 * opponent, and the whole lineup behind a toggle. `names` maps team_players ids to names.
 */
export function PublishedLineup({
  published,
  opponents,
  names,
  myPlayerId,
}: {
  published: Published;
  opponents: BundesligaTeam[];
  names: Record<string, string>;
  myPlayerId: string | null;
}) {
  const { t, i18n } = useTranslation();
  const [showAll, setShowAll] = useState(false);
  const opponentIds = opponents.map((o) => o.pz_team_id);
  const mine = myPlayerId ? gamesOfPlayer(published.lineups, opponentIds, myPlayerId) : [];
  const name = (id: string | null) => (id ? (names[id] ?? id) : t('bundesliga.lineup.free'));
  const publishedAt = new Intl.DateTimeFormat(i18n.resolvedLanguage, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(published.published_at));

  return (
    <div className="flex flex-col gap-2 border-t pt-3">
      <div className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        {t('bundesliga.lineup.myGames', { count: mine.length })}
      </div>
      {mine.length === 0 ? (
        <p className="text-xs text-muted-foreground">{t('bundesliga.lineup.notSet')}</p>
      ) : (
        opponents
          .filter((o) => mine.some((g) => g.opponentTeamId === o.pz_team_id))
          .map((o) => (
            <div key={o.pz_team_id} className="flex flex-col gap-1.5">
              <OpponentLine team={o} />
              <ul className="flex flex-col gap-1.5">
                {mine
                  .filter((g) => g.opponentTeamId === o.pz_team_id)
                  .map((g) => (
                    <li key={g.board} className="flex items-center gap-2 rounded-lg bg-primary/10 px-3 py-2 text-sm">
                      <span className="w-16 shrink-0 font-semibold">{boardDef(g.board).label}</span>
                      <span className="min-w-0 flex-1 truncate">
                        {g.partnerId
                          ? t('bundesliga.lineup.with', { name: name(g.partnerId) })
                          : t('bundesliga.lineup.partnerOpen')}
                      </span>
                      <span className="shrink-0 text-xs text-muted-foreground">
                        {t('bundesliga.lineup.block', { block: boardDef(g.board).block })}
                      </span>
                    </li>
                  ))}
              </ul>
            </div>
          ))
      )}

      <Button
        variant="ghost"
        size="sm"
        className="self-start px-0 text-primary"
        aria-expanded={showAll}
        onClick={() => setShowAll((s) => !s)}
      >
        <ChevronDown className={cn('transition-transform', showAll && 'rotate-180')} />
        {showAll ? t('bundesliga.lineup.hideAll') : t('bundesliga.lineup.showAll')}
      </Button>

      {showAll &&
        opponents
          .filter((o) => published.lineups[o.pz_team_id])
          .map((o) => {
            const lineup = published.lineups[o.pz_team_id];
            return (
              <div key={o.pz_team_id} className="flex flex-col gap-1.5 border-t pt-2">
                <OpponentLine team={o} />
                {(['A', 'B'] as Block[]).map((block) => (
                  <div key={block} className="flex flex-col gap-1">
                    <div className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                      {t('bundesliga.lineup.block', { block })}
                    </div>
                    <dl className="grid grid-cols-[4rem_1fr] gap-x-2 gap-y-1 text-xs">
                      {BOARDS.filter((b) => b.block === block).map((b) => {
                        const seats = lineup[b.id] ?? [null, null];
                        const me = !!myPlayerId && seats.includes(myPlayerId);
                        return (
                          <div key={b.id} className="contents">
                            <dt className="font-semibold">{b.label}</dt>
                            <dd className={cn('min-w-0 truncate', me && 'font-semibold text-primary')}>
                              {seats.map(name).join(' · ')}
                            </dd>
                          </div>
                        );
                      })}
                    </dl>
                  </div>
                ))}
              </div>
            );
          })}

      <p className="text-xs text-muted-foreground">{t('bundesliga.lineup.publishedAt', { date: publishedAt })}</p>
    </div>
  );
}
