import { supabase } from '@/lib/supabase';
import { Tables } from '@/types/supabase-generated.types';

export type TournamentCostRow = Tables<'tournament_costs'>;
export type TournamentCostInsert = Omit<TournamentCostRow, 'id' | 'user_id' | 'created_at'>;
export type TournamentCostUpdate = Partial<TournamentCostInsert>;

const db = () => supabase.from('tournament_costs');

export const TournamentCostRepository = {
  async fetchAll(userId: string): Promise<TournamentCostRow[]> {
    const { data } = await db()
      .select('*')
      .eq('user_id', userId)
      .order('date', { ascending: false })
      .order('created_at', { ascending: false })
      .throwOnError();
    return data ?? [];
  },

  async insert(userId: string, row: TournamentCostInsert): Promise<TournamentCostRow> {
    const { data } = await db()
      .insert({ ...row, user_id: userId })
      .select()
      .single()
      .throwOnError();
    return data;
  },

  async update(id: string, patch: TournamentCostUpdate): Promise<void> {
    await db().update(patch).eq('id', id).throwOnError();
  },

  async remove(id: string): Promise<void> {
    await db().delete().eq('id', id).throwOnError();
  },
};
