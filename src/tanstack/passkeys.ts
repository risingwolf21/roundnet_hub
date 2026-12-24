import { queryClient } from '@/lib/queryClient';
import { PasskeyRepository } from '@/repository/PasskeyRepository';
import { useMutation, useQuery } from '@tanstack/react-query';

const passkeysKey = ['passkeys'];

export const useOwnPasskeys = () =>
  useQuery({ queryKey: passkeysKey, queryFn: PasskeyRepository.fetchOwn, meta: { suppressErrorToast: true } });

export const useAddPasskey = () =>
  useMutation({
    mutationFn: PasskeyRepository.add,
    onSettled: () => queryClient.invalidateQueries({ queryKey: passkeysKey }),
  });

export const useRemovePasskey = () =>
  useMutation({
    mutationFn: PasskeyRepository.remove,
    onSettled: () => queryClient.invalidateQueries({ queryKey: passkeysKey }),
  });
