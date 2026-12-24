import { queryClient } from '@/lib/queryClient';
import { UserRepository } from '@/repository/UserRepository';
import { UserWithGroups } from '@/types/supabaseTypes';
import { dataURLtoFile, readFile } from '@/utils';
import { useMutation, useQuery } from '@tanstack/react-query';
import { t } from 'i18next';
import { v4 as uuid } from 'uuid';
import { authKeys } from './auth';

export const useSelectableUsers = (usersToFilter: string[], onlyUsers?: string[]) =>
  useQuery<User[]>({
    queryKey: ['users', 'searchAndSelectDialog', ...usersToFilter, 'only', ...(onlyUsers ?? [])],
    queryFn: () => UserRepository.fetchUsers(onlyUsers, usersToFilter.filter(Boolean)),
  });

export const useCalendarFeedToken = () =>
  useQuery({
    queryKey: ['calendar-feed-token'],
    queryFn: () => UserRepository.fetchCalendarFeedToken(),
    staleTime: Infinity,
  });

export const useResetCalendarFeedToken = () =>
  useMutation({
    mutationFn: () => UserRepository.fetchCalendarFeedToken(true),
    onSuccess: (token) => queryClient.setQueryData(['calendar-feed-token'], token),
  });

export const useProfile = (userId: string) =>
  useQuery({
    queryKey: ['profile', userId],
    queryFn: async () => {
      const [user, player] = await Promise.all([
        UserRepository.fetchProfile(userId),
        UserRepository.fetchLinkedPlayer(userId),
      ]);

      return {
        user: user ?? null,
        player: player ?? null,
        avatarUrl: user?.avatarUrl || player?.rg_avatar_url || null,
        displayName: user?.name || player?.display_name || t('profile.unknownPlayer'),
      };
    },
  });

const uploadAvatarImage = async (file: Blob, fileName: string, user: User) => {
  const compressedFile = await readFile(file);
  if (compressedFile && typeof compressedFile === 'string') {
    const { data: list, error } = await UserRepository.listAvatarFiles(user.id);

    if (error || !list) {
      throw error;
    }

    const filesToRemove = list.map((file) => `${user.id}/${file.name}`);

    if (filesToRemove.length > 0) {
      await UserRepository.removeAvatarFiles(filesToRemove);
    }

    const { data: uploadData, error: uploadError } = await UserRepository.uploadAvatar(
      `${user.id}/${fileName}`,
      dataURLtoFile(compressedFile, fileName),
      { upsert: true }
    );
    if (uploadError) {
      throw uploadError;
    }
    if (!uploadData || !uploadData.path) {
      throw new Error(t('profile.avatarErrors.uploadFailed'));
    }

    return UserRepository.getAvatarUrl(uploadData.path);
  }
  return null;
};

export async function compress(file: Blob | File, convertSize: number) {
  const { default: Compressor } = await import('compressorjs');
  return await new Promise<File | Blob>((resolve, reject) => {
    new Compressor(file, {
      convertSize,
      success: resolve,
      error: reject,
    });
  });
}

export const useUpdateUserProfile = (user: User) =>
  useMutation({
    meta: { suppressErrorToast: true },
    mutationFn: async ({
      displayName,
      fullName,
      avatarUrl,
      croppedImage,
    }: {
      displayName: string;
      fullName: string;
      avatarUrl: string | null;
      croppedImage: string | null;
    }) => {
      let newAvatarUrl: string | null = null;
      if (croppedImage) {
        const fileName = uuid() + '.jpg';
        const result = await compress(dataURLtoFile(croppedImage, fileName), 1000000);
        newAvatarUrl = await uploadAvatarImage(result, fileName, user);
      }

      const data = await UserRepository.updateProfile(user.id, {
        name: fullName,
        displayName,
        avatarUrl: newAvatarUrl ?? avatarUrl,
      });

      const { supabase } = await import('@/lib/supabase');
      const { error } = await supabase.auth.updateUser({
        data: { displayName, name: fullName, avatarUrl: newAvatarUrl ?? avatarUrl },
      });
      if (error) {
        throw error;
      }
      return data;
    },
    onMutate: async ({ displayName, fullName }) => {
      await queryClient.cancelQueries({ queryKey: authKeys.currentUser(user.id) });

      const previousUser = queryClient.getQueryData<UserWithGroups | null>(authKeys.currentUser(user.id));

      if (previousUser) {
        const newUser = {
          ...previousUser,
          displayName: displayName,
          name: fullName,
        };
        queryClient.setQueryData<UserWithGroups | null>(authKeys.currentUser(user.id), newUser);
      }

      return { previousUser };
    },
    onError: (_error, _variables, context) => {
      if (context?.previousUser) {
        queryClient.setQueryData(authKeys.currentUser(user.id), context.previousUser);
      }
    },
  });

export const useUpdateLanguage = (user: User) =>
  useMutation({
    mutationFn: (language: 'de' | 'en') => UserRepository.updateProfile(user.id, { language }),
    onSuccess: (_data, language) =>
      queryClient.setQueryData<UserWithGroups | null>(authKeys.currentUser(user.id), (prev) =>
        prev ? { ...prev, language } : prev
      ),
  });

/** Saves the picked middle tabs (null = default). The bar changes at once and goes back if saving fails. */
export const useUpdateTabBar = (user: User) =>
  useMutation({
    // Quick picks are saved one after another, so the last pick is the one that stays.
    scope: { id: `tab-bar-${user.id}` },
    mutationFn: (tab_bar: string[] | null) => UserRepository.updateProfile(user.id, { tab_bar }),
    onMutate: async (tab_bar) => {
      await queryClient.cancelQueries({ queryKey: authKeys.currentUser(user.id) });
      const previous = queryClient.getQueryData<UserWithGroups | null>(authKeys.currentUser(user.id));
      queryClient.setQueryData<UserWithGroups | null>(authKeys.currentUser(user.id), (prev) =>
        prev ? { ...prev, tab_bar } : prev
      );
      return { previous };
    },
    onError: (_error, _tab_bar, context) => {
      if (context?.previous) queryClient.setQueryData(authKeys.currentUser(user.id), context.previous);
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: authKeys.currentUser(user.id) }),
  });

export const useUpdateAvatarFromPlayerMutation = (user: User) =>
  useMutation({
    mutationFn: async ({ avatarUrl }: { avatarUrl: string | null | undefined }) => {
      const { data: list, error } = await UserRepository.listAvatarFiles(user.id);
      if (error || !list) throw error ?? new Error(t('profile.avatarErrors.listFailed'));

      const filesToRemove = list.map((file) => `${user.id}/${file.name}`);
      if (filesToRemove.length > 0) {
        await UserRepository.removeAvatarFiles(filesToRemove);
      }

      return UserRepository.updateProfile(user.id, { avatarUrl: avatarUrl ?? null });
    },
  });
