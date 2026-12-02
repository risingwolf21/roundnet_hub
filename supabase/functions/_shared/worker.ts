// Background edge functions are called by the database (public.invoke_edge_function) with the
// anon key, which is public. They additionally require the x-worker-secret header, a random
// secret the database keeps in its vault (EDGE_WORKER_SECRET), checked here via the service role.
export async function isWorkerCall(req: Request): Promise<boolean> {
  const secret = req.headers.get('x-worker-secret');
  if (!secret) return false;
  const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
  const res = await fetch(`${Deno.env.get('SUPABASE_URL')}/rest/v1/rpc/is_worker_secret`, {
    method: 'POST',
    headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ p_secret: secret }),
  });
  return res.ok && (await res.json()) === true;
}

export const notAWorkerCall = () => new Response('Unauthorized', { status: 401 });
