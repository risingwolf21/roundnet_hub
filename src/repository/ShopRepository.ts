import { supabase } from '@/lib/supabase';

/** A group whose shop the signed-in person sees, and whether they run it (group admin or shop.manage). */
export type ShopGroup = { group: string; name: string; color: string; can_manage: boolean };

/** A group order round (Sammelbestellung). Drafts (opened_at null) are only visible to managers. */
export type ShopRound = {
  id: string;
  group: string;
  name: string;
  closes_at: string;
  opened_at: string | null;
  closed_at: string | null;
  arrived_at: string | null;
  created_at: string;
};

/** A value an item asks for per piece, e.g. the name on a jersey; a filled field adds price_cents per piece. */
export type ShopItemField = {
  id: string;
  item: string;
  label: string;
  kind: 'text' | 'number' | 'choice' | 'code';
  required: boolean;
  max_length: number | null;
  min_value: number | null;
  max_value: number | null;
  options: string[];
  position: number;
  /** Surcharge per piece when the field is filled. */
  price_cents: number;
};

/** price_cents: the variant's own price; null = the item's price. */
export type ShopVariant = {
  id: string;
  item: string;
  value1: string;
  value2: string;
  position: number;
  stock: number;
  price_cents: number | null;
};

export type ShopItem = {
  id: string;
  group: string;
  name: string;
  description: string;
  price_cents: number;
  /** Variant axis names ("Größe", "Farbe"); null when not used. */
  axis1: string | null;
  axis2: string | null;
  size_chart_path: string | null;
  archived_at: string | null;
  created_at: string;
  /** The order round the item belongs to; null for stock items. */
  round: string | null;
  variants: ShopVariant[];
  fields: ShopItemField[];
  /** Public URLs of the photos, in order. */
  images: { id: string; path: string; position: number; url: string }[];
};

export type ShopOrderLine = {
  id: string;
  item: string | null;
  variant: string | null;
  item_name: string;
  variant_label: string;
  quantity: number;
  unit_price_cents: number;
  /** Custom field values, copied with their labels. */
  fields: ShopLineField[];
};

export type ShopLineField = { field: string; label: string; value: string };

export type ShopOrder = {
  id: string;
  group: string;
  user: string | null;
  created_at: string;
  paid_at: string | null;
  handed_out_at: string | null;
  cancelled_at: string | null;
  round: string | null;
  lines: ShopOrderLine[];
  buyer: { displayName: string | null; avatarUrl: string | null } | null;
};

/** What the item form saves. Variants are matched by their values; stock is per variant. */
export type ShopItemDraft = {
  group: string;
  name: string;
  description: string;
  price_cents: number;
  axis1: string | null;
  axis2: string | null;
  round: string | null;
  variants: { value1: string; value2: string; stock: number; price_cents: number | null }[];
  fields: ShopFieldDraft[];
};

export type ShopFieldDraft = Omit<ShopItemField, 'id' | 'item' | 'position'> & { id?: string };

export type ShopRoundDraft = { group: string; name: string; closes_at: string };

/** One cart entry of a round order; `fields` maps field id to value. */
export type ShopCartLine = { variant: string; quantity: number; fields: Record<string, string> };

const BUCKET = 'shop';

export const shopFileUrl = (path: string) => supabase.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;

const ITEM_SELECT =
  '*, variants:shop_item_variants(*), images:shop_item_images(id, path, position), fields:shop_item_fields(*)';
const ORDER_SELECT = '*, lines:shop_order_lines(*), buyer:user!shop_orders_user_fkey(displayName, avatarUrl)';

type ItemRow = Omit<ShopItem, 'images'> & { images: { id: string; path: string; position: number }[] };

const toItem = (row: ItemRow): ShopItem => ({
  ...row,
  variants: [...row.variants].sort((a, b) => a.position - b.position),
  fields: [...row.fields].sort((a, b) => a.position - b.position),
  images: [...row.images].sort((a, b) => a.position - b.position).map((x) => ({ ...x, url: shopFileUrl(x.path) })),
});

export const ShopRepository = {
  async fetchGroups(): Promise<ShopGroup[]> {
    const { data } = await supabase.rpc('shop_my_groups').throwOnError();
    return data ?? [];
  },

  /** Every item of the caller's shops, archived ones included (managers see them in their own section). */
  async fetchItems(): Promise<ShopItem[]> {
    const { data } = await supabase.from('shop_items').select(ITEM_SELECT).order('name').throwOnError();
    return ((data ?? []) as unknown as ItemRow[]).map(toItem);
  },

  /** Members get their own orders, managers every order of their groups. Newest first. */
  async fetchOrders(): Promise<ShopOrder[]> {
    const { data } = await supabase
      .from('shop_orders')
      .select(ORDER_SELECT)
      .order('created_at', { ascending: false })
      .limit(500)
      .throwOnError();
    return (data ?? []) as unknown as ShopOrder[];
  },

  async fetchRounds(): Promise<ShopRound[]> {
    const { data } = await supabase
      .from('shop_rounds')
      .select('*')
      .order('closes_at', { ascending: false })
      .throwOnError();
    return data ?? [];
  },

  async createRound(draft: ShopRoundDraft): Promise<string> {
    const { data } = await supabase.from('shop_rounds').insert(draft).select('id').single().throwOnError();
    return data.id;
  },

  async updateRound(
    id: string,
    changes: Partial<Pick<ShopRound, 'name' | 'closes_at' | 'opened_at' | 'closed_at' | 'arrived_at'>>
  ): Promise<void> {
    await supabase.from('shop_rounds').update(changes).eq('id', id).throwOnError();
  },

  async deleteRound(id: string): Promise<void> {
    await supabase.from('shop_rounds').delete().eq('id', id).throwOnError();
  },

  /** Places or replaces the caller's order in the round; returns the order id. */
  async submitRoundOrder(round: string, lines: ShopCartLine[]): Promise<string> {
    const { data } = await supabase.rpc('shop_submit_round_order', { p_round: round, p_lines: lines }).throwOnError();
    return data as string;
  },

  async placeOrder(variant: string, quantity: number, fields: Record<string, string>): Promise<string> {
    const { data } = await supabase
      .rpc('shop_place_order', { p_variant: variant, p_quantity: quantity, p_fields: fields })
      .throwOnError();
    return data as string;
  },

  async cancelOrder(order: string): Promise<void> {
    await supabase.rpc('shop_cancel_order', { p_order: order }).throwOnError();
  },

  async setOrderStatus(order: string, status: { paid?: boolean; handedOut?: boolean }): Promise<void> {
    await supabase
      .rpc('shop_set_order_status', { p_order: order, p_paid: status.paid, p_handed_out: status.handedOut })
      .throwOnError();
  },

  /** Creates or updates the item and brings its variants in line with the draft; returns the item id. */
  async saveItem(draft: ShopItemDraft, item?: ShopItem): Promise<string> {
    const fields = {
      name: draft.name,
      description: draft.description,
      price_cents: draft.price_cents,
      axis1: draft.axis1,
      axis2: draft.axis2,
    };
    let id = item?.id;
    if (id) {
      await supabase.from('shop_items').update(fields).eq('id', id).throwOnError();
    } else {
      const { data } = await supabase
        .from('shop_items')
        .insert({ ...fields, group: draft.group, round: draft.round })
        .select('id')
        .single()
        .throwOnError();
      id = data.id;
    }

    const keptFields = new Set(draft.fields.flatMap((f) => (f.id ? [f.id] : [])));
    const removedFields = (item?.fields ?? []).filter((f) => !keptFields.has(f.id));
    if (removedFields.length > 0) {
      await supabase
        .from('shop_item_fields')
        .delete()
        .in(
          'id',
          removedFields.map((f) => f.id)
        )
        .throwOnError();
    }
    for (const [position, { id: fieldId, ...field }] of draft.fields.entries()) {
      if (fieldId)
        await supabase
          .from('shop_item_fields')
          .update({ ...field, position })
          .eq('id', fieldId)
          .throwOnError();
      else
        await supabase
          .from('shop_item_fields')
          .insert({ ...field, position, item: id! })
          .throwOnError();
    }

    const key = (v: { value1: string; value2: string }) => `${v.value1}\u0000${v.value2}`;
    const wanted = new Set(draft.variants.map(key));
    const removed = (item?.variants ?? []).filter((v) => !wanted.has(key(v)));
    if (removed.length > 0) {
      await supabase
        .from('shop_item_variants')
        .delete()
        .in(
          'id',
          removed.map((v) => v.id)
        )
        .throwOnError();
    }
    await supabase
      .from('shop_item_variants')
      .upsert(
        draft.variants.map((v, position) => ({
          item: id!,
          value1: v.value1,
          value2: v.value2,
          stock: v.stock,
          price_cents: v.price_cents,
          position,
        })),
        { onConflict: 'item,value1,value2' }
      )
      .throwOnError();
    return id;
  },

  async setArchived(id: string, archived: boolean): Promise<void> {
    await supabase
      .from('shop_items')
      .update({ archived_at: archived ? new Date().toISOString() : null })
      .eq('id', id)
      .throwOnError();
  },

  async uploadFile(item: string, file: Blob, extension: string): Promise<string> {
    const path = `${item}/${crypto.randomUUID()}.${extension}`;
    await supabase.storage
      .from(BUCKET)
      .upload(path, file, { contentType: file.type || undefined })
      .then(({ error }) => {
        if (error) throw error;
      });
    return path;
  },

  async removeFiles(paths: string[]): Promise<void> {
    if (paths.length === 0) return;
    // A file left behind is harmless (public, unlinked); the database rows are what count.
    await supabase.storage.from(BUCKET).remove(paths);
  },

  async addImages(item: string, images: { path: string; position: number }[]): Promise<void> {
    if (images.length === 0) return;
    await supabase
      .from('shop_item_images')
      .insert(images.map((x) => ({ ...x, item })))
      .throwOnError();
  },

  async removeImages(ids: string[]): Promise<void> {
    if (ids.length === 0) return;
    await supabase.from('shop_item_images').delete().in('id', ids).throwOnError();
  },

  async setSizeChart(item: string, path: string | null): Promise<void> {
    await supabase.from('shop_items').update({ size_chart_path: path }).eq('id', item).throwOnError();
  },
};
