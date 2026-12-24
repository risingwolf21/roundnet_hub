import { Database } from '@/types/supabase-generated.types';
import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

export const supabase = createClient<Database>(supabaseUrl ?? '', supabaseKey ?? '', {
  auth: {
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
    experimental: { passkey: true },
  },
  // React Query already retries failed reads; a second retry here would only delay the error screens.
  db: { retry: false },
  global: {
    headers: {
      app_version: APP_VERSION ?? '',
    },
  },
});
