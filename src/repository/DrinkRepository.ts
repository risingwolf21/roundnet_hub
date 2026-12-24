import { supabase } from '@/lib/supabase';
import { DrinkCounter, PaymentHistory } from '@/types/supabaseTypes';
import { PostgrestSingleResponse } from '@supabase/supabase-js';

export type HistoryWithPayment = FullHistory & { payments?: { paymentState: string } | null };

export const fetchFullHistory = () => supabase.from('history').select('*, drinkId: drink, drink(*), user(*)');

export const DrinkRepository = {
  /** Uploads a drink picture; returns its public URL, or null when the upload failed. */
  async uploadDrinkImage(file: File): Promise<string | null> {
    const { data, error } = await supabase.storage
      .from('drink')
      .upload(`avatars/${file.name}`, file, { cacheControl: '3600', upsert: true });
    if (error || !data?.path) return null;
    return supabase.storage.from('drink').getPublicUrl(data.path).data.publicUrl;
  },

  async insertHistoryItems(drinks: DrinkCounter[]): Promise<PostgrestSingleResponse<undefined>> {
    const drinksToAdd = drinks.map((drink) => ({ id: drink.id, count: drink.count, price: drink.price }));
    return supabase.rpc('add_drinks_history', { items: drinksToAdd }).throwOnError();
  },

  async fetchPaymentHistory(userId: string): Promise<PaymentHistory[]> {
    const result = await supabase
      .from('history')
      .select('*, drink ( id, name, price ), payments ( paymentState ), voucher')
      .eq('payments.paymentState', 'Open')
      .not('payments', 'is', null)
      .eq('user', userId)
      .returns<PaymentHistory[]>()
      .throwOnError();
    return result.data ?? [];
  },

  async fetchDrinks(): Promise<Drink[]> {
    const result = await supabase
      .from('drink')
      .select('*')
      .order('id', { ascending: false })
      .returns<Drink[]>()
      .throwOnError();
    return result.data ?? [];
  },

  async fetchUserHistoryPage(
    userId: string,
    count: number,
    pageParam: number
  ): Promise<{ data: HistoryWithPayment[]; nextPage: number | undefined }> {
    const { data } = await supabase
      .from('history')
      .select('*, drinkId: drink, drink(*), user(*), payments(paymentState)')
      .not('user', 'is', null)
      .eq('user.id', userId)
      .range(pageParam * count, pageParam * count + count - 1)
      .order('created_at', { ascending: false })
      .returns<HistoryWithPayment[]>()
      .throwOnError();
    const hasMore = (data?.length ?? 0) === count;
    return { data: data ?? [], nextPage: hasMore ? pageParam + 1 : undefined };
  },

  async deleteDrink(drinkId: string) {
    return supabase.from('drink').delete().eq('id', drinkId).throwOnError();
  },

  async insertDrink(drink: Drink) {
    const { id: _id, ...fields } = drink;
    return supabase.from('drink').insert(fields).throwOnError();
  },

  async updateDrink(drink: Drink) {
    const { id, ...fields } = drink;
    return supabase.from('drink').update(fields).eq('id', id).throwOnError();
  },

  async updateHistoryEntry(entryId: number, count: number, amount: number) {
    return supabase.from('history').update({ count, amount }).eq('id', entryId).throwOnError();
  },
};
