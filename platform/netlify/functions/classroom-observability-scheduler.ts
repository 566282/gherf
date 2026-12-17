import { handler as runClassroomObservability } from '../../src/server/classroomObservabilityRunner';

export const config = {
  schedule: '*/20 * * * *',
};

export async function handler() {
  const serviceRoleKey =
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ||
    process.env.SUPABASE_SERVICE_ROLE?.trim() ||
    '';

  if (!serviceRoleKey) {
    return {
      statusCode: 500,
      body: JSON.stringify({ ok: false, error: 'Missing SUPABASE_SERVICE_ROLE_KEY.' }),
    };
  }

  return runClassroomObservability({
    httpMethod: 'POST',
    headers: { authorization: `Bearer ${serviceRoleKey}` },
    body: null,
  });
}