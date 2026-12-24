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

const inOrder = <Entry extends { position: number }>(entries: Entry[]) =>
  [...entries].sort((first, second) => first.position - second.position);

const toItem = (row: ItemRow): ShopItem => ({
  ...row,
  variants: inOrder(row.variants),
  fields: inOrder(row.fields),
  images: inOrder(row.images).map((image) => ({ ...image, url: shopFileUrl(image.path) })),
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

  /** Creates or updates the item with its fields and variants; returns the item id. */
  async saveItem(draft: ShopItemDraft, item?: ShopItem): Promise<string> {
    const id = await saveItemRow(draft, item);
    await saveFields(id, draft.fields, item?.fields ?? []);
    await saveVariants(id, draft.variants, item?.variants ?? []);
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
      .insert(images.map((image) => ({ ...image, item })))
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

const saveItemRow = async (draft: ShopItemDraft, item?: ShopItem): Promise<string> => {
  const { name, description, price_cents, axis1, axis2 } = draft;
  const values = { name, description, price_cents, axis1, axis2 };
  if (item) {
    await supabase.from('shop_items').update(values).eq('id', item.id).throwOnError();
    return item.id;
  }
  const { data } = await supabase
    .from('shop_items')
    .insert({ ...values, group: draft.group, round: draft.round })
    .select('id')
    .single()
    .throwOnError();
  return data.id;
};

/** Removes the fields that are no longer wanted, then saves the others in their new order. */
const saveFields = async (item: string, fields: ShopFieldDraft[], storedFields: ShopItemField[]) => {
  const removedIds = storedFields.map((stored) => stored.id).filter((id) => !fields.some((field) => field.id === id));
  if (removedIds.length > 0) {
    await supabase.from('shop_item_fields').delete().in('id', removedIds).throwOnError();
  }

  for (const [position, { id, ...field }] of fields.entries()) {
    const values = { ...field, position };
    if (id) {
      await supabase.from('shop_item_fields').update(values).eq('id', id).throwOnError();
    } else {
      await supabase
        .from('shop_item_fields')
        .insert({ ...values, item })
        .throwOnError();
    }
  }
};

/** Variants are matched by their values, so a variant keeps its id, which orders refer to, when only its stock changes. */
const saveVariants = async (item: string, variants: ShopItemDraft['variants'], storedVariants: ShopVariant[]) => {
  const isWanted = (stored: ShopVariant) =>
    variants.some((variant) => variant.value1 === stored.value1 && variant.value2 === stored.value2);
  const removedIds = storedVariants.filter((stored) => !isWanted(stored)).map((stored) => stored.id);
  if (removedIds.length > 0) {
    await supabase.from('shop_item_variants').delete().in('id', removedIds).throwOnError();
  }

  await supabase
    .from('shop_item_variants')
    .upsert(
      variants.map(({ value1, value2, stock, price_cents }, position) => ({
        item,
        value1,
        value2,
        stock,
        price_cents,
        position,
      })),
      { onConflict: 'item,value1,value2' }
    )
    .throwOnError();
};
