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

      const removed = (item?.images ?? []).filter((x) => !files.kept.some((k) => k.id === x.id));
      await ShopRepository.removeImages(removed.map((x) => x.id));
      await ShopRepository.removeFiles(removed.map((x) => x.path));
      const paths = await Promise.all(
        files.added.map(async (file) => ShopRepository.uploadFile(id, await compressImage(file), 'jpg'))
      );
      const start = files.kept.reduce((max, x) => Math.max(max, x.position + 1), 0);
      await ShopRepository.addImages(
        id,
        paths.map((path, i) => ({ path, position: start + i }))
      );

      if (files.sizeChart !== undefined) {
        const old = item?.size_chart_path;
        const chart = files.sizeChart;
        const path = chart
          ? await ShopRepository.uploadFile(
              id,
              chart.type.startsWith('image/') ? await compressImage(chart) : chart,
              chart.type === 'application/pdf' ? 'pdf' : 'jpg'
            )
          : null;
        await ShopRepository.setSizeChart(id, path);
        if (old) await ShopRepository.removeFiles([old]);
      }
      return id;
    },
    onSettled: invalidateAll,
  });

export const useArchiveShopItem = () =>
  useMutation({
    mutationFn: ({ id, archived }: { id: string; archived: boolean }) => ShopRepository.setArchived(id, archived),
    onSettled: invalidateAll,
  });
