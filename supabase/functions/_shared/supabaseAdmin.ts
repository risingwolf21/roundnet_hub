import { createClient } from 'supabase';
import { Database } from './supabase-generated.types.ts';

/** Service-role client (bypasses RLS). Only for server-side work after the caller was checked. */
export const createAdminClient = () =>
  createClient<Database>(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false },
  });
