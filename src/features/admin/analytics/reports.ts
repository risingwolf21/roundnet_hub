import type { RpcName } from '@/tanstack/admin';
import { Beer, CalendarDays, Megaphone, Trophy } from 'lucide-react';
import type { ElementType } from 'react';

/** One line of a report: a person and the numbers the report's database function returns. */
export type ReportRow = Record<string, any>;

export type ReportDef = {
  id: 'trainers' | 'attendance' | 'drinks' | 'inactive';
  rpc: RpcName;
  icon: ElementType;
  /** The number people are ranked by. */
  countField: string;
  /** Reports with a group filter (null = all groups). */
  groupFilter?: boolean;
  /** Reports that need a challenge before they can run. */
  challenge?: boolean;
};

export const REPORTS: ReportDef[] = [
  {
    id: 'trainers',
    rpc: 'admin_analytics_trainer_ranking',
    icon: Megaphone,
    countField: 'trainer_count',
    groupFilter: true,
  },
  { id: 'attendance', rpc: 'admin_analytics_attendance_ranking', icon: CalendarDays, countField: 'attendance_count' },
  { id: 'drinks', rpc: 'admin_analytics_drinks_ranking', icon: Beer, countField: 'drinks_count' },
  {
    id: 'inactive',
    rpc: 'admin_challenge_zero_points_candidates',
    icon: Trophy,
    countField: 'attendance_count',
    challenge: true,
  },
];

export const sum = (rows: ReportRow[], field: string) =>
  rows.reduce((total, row) => total + Number(row[field] ?? 0), 0);
