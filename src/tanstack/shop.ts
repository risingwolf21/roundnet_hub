import { useGrants } from '@/features/auth/GrantsContext';
import { compressImage } from '@/features/announcements/imageResize';
import { queryClient } from '@/lib/queryClient';
import {
  ShopCartLine,
  ShopItem,
  ShopItemDraft,
  ShopOrder,
  ShopRepository,
  ShopRound,
  ShopRoundDraft,
} from '@/repository/ShopRepository';
import { useMutation, useQuery } from '@tanstack/react-query';

export const shopKeys = {
  all: ['shop'] as const,
  groups: () => [...shopKeys.all, 'groups'] as const,
  items: () => [...shopKeys.all, 'items'] as const,
  orders: () => [...shopKeys.all, 'orders'] as const,
  rounds: () => [...shopKeys.all, 'rounds'] as const,
};

export const useShopGroups = () => {
  const { hasFeat } = useGrants();
  return useQuery({
    queryKey: shopKeys.groups(),
    queryFn: () => ShopRepository.fetchGroups(),
    enabled: hasFeat('shop'),
  });
};

export const useShopItems = () => useQuery({ queryKey: shopKeys.items(), queryFn: () => ShopRepository.fetchItems() });

export const useShopOrders = () =>
  useQuery({ queryKey: shopKeys.orders(), queryFn: () => ShopRepository.fetchOrders() });

export const useShopRounds = () =>
  useQuery({ queryKey: shopKeys.rounds(), queryFn: () => ShopRepository.fetchRounds() });

/** Open = not cancelled and not yet both paid and handed out. */
export const isOrderOpen = (order: ShopOrder) => !order.cancelled_at && !(order.paid_at && order.handed_out_at);

export const orderTotalCents = (order: ShopOrder) =>
  order.lines.reduce((sum, line) => sum + line.quantity * line.unit_price_cents, 0);

const invalidateAll = () => queryClient.invalidateQueries({ queryKey: shopKeys.all });

export const usePlaceShopOrder = () =>
  useMutation({
    mutationFn: ({
      variant,
      quantity,
      fields,
    }: {
      variant: string;
      quantity: number;
      fields: Record<string, string>;
    }) => ShopRepository.placeOrder(variant, quantity, fields),
    onSettled: invalidateAll,
  });

export const useSubmitRoundOrder = () =>
  useMutation({
    mutationFn: ({ round, lines }: { round: string; lines: ShopCartLine[] }) =>
      ShopRepository.submitRoundOrder(round, lines),
    onSettled: invalidateAll,
  });

/** Creates a round (no id) or changes it; `reopen` also takes a closed round back to taking orders. Returns the round id. */
export const useSaveShopRound = () =>
  useMutation({
    mutationFn: async ({ id, draft, reopen }: { id?: string; draft: ShopRoundDraft; reopen?: boolean }) => {
      if (!id) return ShopRepository.createRound(draft);
      await ShopRepository.updateRound(id, {
        name: draft.name,
        closes_at: draft.closes_at,
        ...(reopen && { closed_at: null }),
      });
      return id;
    },
    onSettled: invalidateAll,
  });

export const useUpdateShopRound = () =>
  useMutation({
    mutationFn: ({ id, ...changes }: { id: string } & Parameters<typeof ShopRepository.updateRound>[1]) =>
      ShopRepository.updateRound(id, changes),
    onSettled: invalidateAll,
  });

export const useDeleteShopRound = () =>
  useMutation({
    mutationFn: (round: ShopRound) => ShopRepository.deleteRound(round.id),
    onSettled: invalidateAll,
  });

export const useCancelShopOrder = () =>
  useMutation({
    mutationFn: (order: string) => ShopRepository.cancelOrder(order),
    onSettled: invalidateAll,
  });

export const useSetShopOrderStatus = () =>
  useMutation({
    mutationFn: ({ order, ...status }: { order: string; paid?: boolean; handedOut?: boolean }) =>
      ShopRepository.setOrderStatus(order, status),
    onSettled: invalidateAll,
  });

export type ShopItemFiles = {
  /** Stored photos that stay, in their new order. */
  kept: ShopItem['images'];
  added: File[];
  /** undefined = unchanged, null = removed, File = replaced. */
  sizeChart?: File | null;
};

/** Saves the item, its variants, photos and size chart; returns the item id. */
export const useSaveShopItem = () =>
  useMutation({
    mutationFn: async ({ draft, item, files }: { draft: ShopItemDraft; item?: ShopItem; files: ShopItemFiles }) => {
      const id = await ShopRepository.saveItem(draft, item);
      await savePhotos(id, files, item?.images ?? []);
      await saveSizeChart(id, files.sizeChart, item?.size_chart_path);
      return id;
    },
    onSettled: invalidateAll,
  });

const savePhotos = async (item: string, { kept, added }: ShopItemFiles, stored: ShopItem['images']) => {
  const removed = stored.filter((image) => !kept.some((keptImage) => keptImage.id === image.id));
  await ShopRepository.removeImages(removed.map((image) => image.id));
  await ShopRepository.removeFiles(removed.map((image) => image.path));

  const uploads = added.map(async (file) => ShopRepository.uploadFile(item, await compressImage(file), 'jpg'));
  const paths = await Promise.all(uploads);
  // New photos go after the last one that stays.
  const firstPosition = Math.max(-1, ...kept.map((image) => image.position)) + 1;
  await ShopRepository.addImages(
    item,
    paths.map((path, index) => ({ path, position: firstPosition + index }))
  );
};

const saveSizeChart = async (
  item: string,
  sizeChart: ShopItemFiles['sizeChart'],
  storedPath: string | null | undefined
) => {
  if (sizeChart === undefined) return;
  await ShopRepository.setSizeChart(item, sizeChart && (await uploadSizeChart(item, sizeChart)));
  if (storedPath) await ShopRepository.removeFiles([storedPath]);
};

const uploadSizeChart = async (item: string, file: File) => {
  const isImage = file.type.startsWith('image/');
  const extension = file.type === 'application/pdf' ? 'pdf' : 'jpg';
  return ShopRepository.uploadFile(item, isImage ? await compressImage(file) : file, extension);
};

export const useArchiveShopItem = () =>
  useMutation({
    mutationFn: ({ id, archived }: { id: string; archived: boolean }) => ShopRepository.setArchived(id, archived),
    onSettled: invalidateAll,
  });
