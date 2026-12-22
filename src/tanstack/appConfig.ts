import { supabase } from '@/lib/supabase';
import { useQuery } from '@tanstack/react-query';

/** All per-tenant settings of public.app_config (key -> value); loaded once at sign-in by the GrantsProvider. */
export const useAppConfig = (enabled = true) =>
  useQuery({
    queryKey: ['app_config'],
    enabled,
    queryFn: async () => {
      const result = await supabase.from('app_config').select('key, value').throwOnError();
      return Object.fromEntries((result.data ?? []).map((row) => [row.key, row.value.trim()])) as Record<
        string,
        string
      >;
    },
    staleTime: 60 * 60 * 1000,
  });
