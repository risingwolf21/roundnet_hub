// CORS for functions the app calls from the browser. app_version is a global header of the app's supabase client,
// so supabase.functions.invoke sends it with every call; the preflight fails if it is not allowed here.
export const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, accept-language, app_version',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
