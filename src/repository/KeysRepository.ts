import { supabase } from '@/lib/supabase';
import { TablesInsert, TablesUpdate } from '@/types/supabase-generated.types';

export const fetchItems = () =>
  supabase.from('items').select('*, full_current_holder: user!items_current_holder_fkey(*)');
export const fetchItemHistory = () =>
  supabase
    .from('item_history')
    .select(
      '*, past_user: user!item_history_past_user_uuid_fkey(*), current_user: user!item_history_current_user_uuid_fkey(*), key: key(*)'
    );

export const KeysRepository = {
  async getItems(): Promise<FullItemHolder[]> {
    const result = await fetchItems().throwOnError();
    return result.data ?? [];
  },

  async giveItemToUser(key: Item, user: User): Promise<null> {
    await supabase
      .rpc('key_handover', {
        p_key_id: key.id,
        p_new_holder: user.id,
      })
      .throwOnError();

    return null;
  },

  async updateItem(item: TablesUpdate<'items'> & { id: number }) {
    const result = await supabase
      .rpc('edit_item', {
        p_color: item.color,
        p_icon: item.icon ?? undefined,
        p_id: item.id,
        p_name: item.name,
      })
      .throwOnError();
    return result.data;
  },

  async insertItem(item: TablesInsert<'items'>) {
    const result = await supabase.from('items').insert(item).select().single().throwOnError();
    return result.data;
  },
};
