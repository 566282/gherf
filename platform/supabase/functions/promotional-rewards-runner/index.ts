import { createClient } from 'npm:@supabase/supabase-js@2';

const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
const anonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? '';

type RoleRow = {
  role: string;
};

function jsonResponse(status: number, body: Record<string, unknown>): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

Deno.serve(async (request) => {
  if (request.method !== 'POST') {
    return jsonResponse(405, { error: 'Method not allowed.' });
  }

  if (!supabaseUrl || !serviceRoleKey) {
    return jsonResponse(500, { error: 'Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY.' });
  }

  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });

  const authorization = request.headers.get('Authorization') ?? '';
  const isServiceRoleCaller = authorization.trim() === `Bearer ${serviceRoleKey}`;

  if (!isServiceRoleCaller) {
    if (!anonKey) {
      return jsonResponse(500, { error: 'Missing SUPABASE_ANON_KEY.' });
    }

    const caller = createClient(supabaseUrl, anonKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
      global: {
        headers: {
          Authorization: authorization,
        },
      },
    });

    const userResult = await caller.auth.getUser();
    if (userResult.error || !userResult.data.user) {
      return jsonResponse(401, { error: 'Unauthorized caller.' });
    }

    const roleResult = await admin
      .from('profiles')
      .select('role')
      .eq('id', userResult.data.user.id)
      .maybeSingle<RoleRow>();

    if (roleResult.error) {
      return jsonResponse(500, { error: roleResult.error.message ?? 'Unable to verify caller.' });
    }

    if (roleResult.data?.role !== 'super_admin') {
      return jsonResponse(403, { error: 'Only super admins or the service-role worker can run reward vault operations.' });
    }
  }

  const requestedBatchSize = Number(new URL(request.url).searchParams.get('batchSize') ?? '200');
  const batchSize = Number.isFinite(requestedBatchSize)
    ? Math.max(1, Math.min(1000, Math.round(requestedBatchSize)))
    : 200;

  const { data, error } = await admin.rpc('promotional_reward_run_ops', {
    p_batch_size: batchSize,
  });

  if (error) {
    return jsonResponse(500, {
      error: error.message ?? 'Unable to run reward vault operations.',
    });
  }

  return jsonResponse(200, { ok: true, result: data });
});
