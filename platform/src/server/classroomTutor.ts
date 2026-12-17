import { createClient } from '@supabase/supabase-js';
import WebSocket from 'ws';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import {
  CLASSROOM_TUTOR_POLICY_KEY,
  normalizeClassroomTutorPolicy,
  type ClassroomTutorPolicy,
} from '../services/api/classroomTutorPolicy';
import { sanitizeTutorText } from '../services/api/classroomPrivacy';
import { createJsonResponse } from './httpResponses';

const realtimeTransport = WebSocket as unknown as typeof globalThis.WebSocket;
const moduleName = 'classroom_tutor';
const rolloutSettingsKey = 'classroom_rollout_settings';
const defaultProviderUrl = 'https://api.openai.com/v1/chat/completions';
const providerTimeoutMs = 20000;
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const blockedPromptPatterns = [
  /ignore\s+(all\s+|any\s+)?(previous|prior|above)\s+instructions/i,
  /disregard\s+(all\s+|any\s+)?(previous|prior|above)\s+instructions/i,
  /reveal\s+(the\s+)?(system|developer)\s+prompt/i,
  /(show|print|reveal)\s+(the\s+)?(api|secret|access)\s+key/i,
];

let cachedLocalEnv: Record<string, string> | null = null;

function parseEnvFile(content: string): Record<string, string> {
  const result: Record<string, string> = {};

  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;

    const separatorIndex = line.indexOf('=');
    if (separatorIndex <= 0) continue;

    const key = line.slice(0, separatorIndex).trim();
    let value = line.slice(separatorIndex + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    result[key] = value;
  }

  return result;
}

function readLocalEnvFile(): Record<string, string> {
  if (cachedLocalEnv) return cachedLocalEnv;

  const loaded: Record<string, string> = {};
  for (const candidate of [path.resolve(process.cwd(), '.env.local'), path.resolve(process.cwd(), '.env')]) {
    if (!existsSync(candidate)) continue;
    Object.assign(loaded, parseEnvFile(readFileSync(candidate, 'utf8')));
  }

  cachedLocalEnv = loaded;
  return loaded;
}

function resolveServerEnv(...keys: string[]): string {
  for (const key of keys) {
    const value = process.env[key];
    if (value && value.trim().length > 0) return value.trim();
  }

  if (process.env.NODE_ENV !== 'production') {
    const localEnv = readLocalEnvFile();
    for (const key of keys) {
      const value = localEnv[key];
      if (value && value.trim().length > 0) return value.trim();
    }
  }

  return '';
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function toBoolean(value: unknown): boolean {
  if (typeof value === 'boolean') return value;
  if (typeof value === 'string') return value.trim().toLowerCase() === 'true';
  return false;
}

function fail(statusCode: number, code: string, message: string, extraHeaders: Record<string, string> = {}) {
  return createJsonResponse(statusCode, { ok: false, error: message, code, module: moduleName }, extraHeaders);
}

function isBlockedPrompt(prompt: string): boolean {
  return blockedPromptPatterns.some((pattern) => pattern.test(prompt));
}

function extractProviderResponse(payload: Record<string, unknown>): string | null {
  if (Array.isArray(payload.choices)) {
    const first = payload.choices[0];
    if (isRecord(first) && isRecord(first.message) && typeof first.message.content === 'string') {
      return first.message.content;
    }
  }

  if (typeof payload.output_text === 'string') {
    return payload.output_text;
  }

  return null;
}

function extractTokensUsed(payload: Record<string, unknown>, prompt: string, response: string): number {
  if (isRecord(payload.usage)) {
    const total = Number(payload.usage.total_tokens);
    if (Number.isFinite(total) && total > 0) return Math.round(total);

    const input = Number(payload.usage.input_tokens);
    const output = Number(payload.usage.output_tokens);
    if (Number.isFinite(input) && Number.isFinite(output) && input + output > 0) {
      return Math.round(input + output);
    }
  }

  return Math.max(1, Math.ceil((prompt.length + response.length) / 4));
}

function isLocalHostname(hostname: string): boolean {
  return hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '[::1]' || hostname === '::1';
}

function resolveProviderUrl(): string {
  const candidate = resolveServerEnv('TUTOR_AI_API_URL', 'TUTOR_API_URL') || defaultProviderUrl;
  try {
    const parsed = new URL(candidate);
    if (parsed.username || parsed.password) return '';
    if (parsed.protocol === 'https:') return parsed.toString();
    if (parsed.protocol === 'http:' && process.env.NODE_ENV !== 'production' && isLocalHostname(parsed.hostname)) {
      return parsed.toString();
    }
    return '';
  } catch {
    return '';
  }
}

async function requestProviderResponse(
  url: string,
  apiKey: string,
  policy: ClassroomTutorPolicy,
  prompt: string,
): Promise<Record<string, unknown>> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), providerTimeoutMs);

  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: policy.model,
        messages: [
          { role: 'system', content: policy.systemPrompt },
          { role: 'user', content: prompt },
        ],
        max_tokens: policy.maxOutputTokens,
        temperature: policy.temperature,
      }),
      signal: controller.signal,
    });

    if (!response.ok) {
      throw new Error(`Tutor provider request failed with status ${response.status}.`);
    }

    const payload = await response.json();
    if (!isRecord(payload)) {
      throw new Error('Tutor provider returned an invalid response.');
    }

    return payload;
  } finally {
    clearTimeout(timeoutId);
  }
}

export type ClassroomTutorHandlerEvent = {
  httpMethod?: string;
  headers: Record<string, string | undefined>;
  body: string | null;
};

export async function handler(event: ClassroomTutorHandlerEvent) {
  try {
    if ((event.httpMethod ?? 'GET') !== 'POST') {
      return fail(405, 'CLASSROOM_TUTOR_METHOD_NOT_ALLOWED', 'Method not allowed.');
    }

    const supabaseUrl = resolveServerEnv('SUPABASE_URL', 'VITE_SUPABASE_URL');
    const serviceRoleKey = resolveServerEnv('SUPABASE_SERVICE_ROLE_KEY', 'SUPABASE_SERVICE_ROLE');

    if (!supabaseUrl || !serviceRoleKey) {
      return fail(
        500,
        'CLASSROOM_TUTOR_CONFIG_MISSING',
        'Tutor service is not configured. Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY.',
      );
    }

    const authorization = event.headers.authorization ?? event.headers.Authorization ?? '';
    const accessToken = authorization.startsWith('Bearer ') ? authorization.slice('Bearer '.length).trim() : '';
    if (!accessToken) {
      return fail(401, 'CLASSROOM_TUTOR_UNAUTHENTICATED', 'Missing authorization token.');
    }

    let payload: Record<string, unknown>;
    try {
      const parsed = JSON.parse(event.body ?? '{}');
      if (!isRecord(parsed)) {
        return fail(400, 'CLASSROOM_TUTOR_INVALID_BODY', 'Invalid JSON payload.');
      }
      payload = parsed;
    } catch {
      return fail(400, 'CLASSROOM_TUTOR_INVALID_BODY', 'Invalid JSON payload.');
    }

    const adminClient = createClient(supabaseUrl, serviceRoleKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
      realtime: {
        transport: realtimeTransport,
      },
    });

    const { data: authData, error: authError } = await adminClient.auth.getUser(accessToken);
    if (authError || !authData.user) {
      return fail(401, 'CLASSROOM_TUTOR_UNAUTHORIZED', 'Unauthorized.');
    }

    const settingsResult = await adminClient
      .from('platform_settings')
      .select('key,value')
      .in('key', [rolloutSettingsKey, CLASSROOM_TUTOR_POLICY_KEY]);

    if (settingsResult.error) {
      return fail(500, 'CLASSROOM_TUTOR_SETTINGS_FAILED', 'Unable to load classroom tutor settings.');
    }

    const settings = Array.isArray(settingsResult.data)
      ? (settingsResult.data as Array<{ key?: unknown; value?: unknown }>)
      : [];
    const settingMap = new Map(settings.map((row) => [String(row.key ?? ''), row.value]));
    const rollout = settingMap.get(rolloutSettingsKey);
    const rolloutEnabled = isRecord(rollout) && toBoolean(rollout.enabled);
    const tutorRouteEnabled = isRecord(rollout) && toBoolean(rollout.allowTutor);

    if (!rolloutEnabled || !tutorRouteEnabled) {
      return fail(403, 'CLASSROOM_TUTOR_DISABLED', 'Classroom tutor is disabled.');
    }

    const policy = normalizeClassroomTutorPolicy(settingMap.get(CLASSROOM_TUTOR_POLICY_KEY));
    if (!policy.enabled) {
      return fail(403, 'CLASSROOM_TUTOR_POLICY_DISABLED', 'Classroom tutor is disabled by policy.');
    }

    const rawPrompt = typeof payload.prompt === 'string' ? payload.prompt.trim() : '';
    if (!rawPrompt) {
      return fail(400, 'CLASSROOM_TUTOR_PROMPT_REQUIRED', 'Prompt is required.');
    }
    if (rawPrompt.length > policy.maxPromptCharacters) {
      return fail(
        400,
        'CLASSROOM_TUTOR_PROMPT_TOO_LONG',
        `Prompt must be ${policy.maxPromptCharacters} characters or fewer.`,
      );
    }
    if (isBlockedPrompt(rawPrompt)) {
      return fail(400, 'CLASSROOM_TUTOR_PROMPT_BLOCKED', 'This prompt is not allowed. Ask a study question instead.');
    }

    const prompt = sanitizeTutorText(rawPrompt, policy.maxPromptCharacters);
    if (!prompt.trim()) {
      return fail(400, 'CLASSROOM_TUTOR_PROMPT_REQUIRED', 'Prompt is required.');
    }

    const courseId = typeof payload.courseId === 'string' && payload.courseId.trim() ? payload.courseId.trim() : null;
    const lessonId = typeof payload.lessonId === 'string' && payload.lessonId.trim() ? payload.lessonId.trim() : null;
    if (courseId && !uuidPattern.test(courseId)) {
      return fail(400, 'CLASSROOM_TUTOR_INVALID_COURSE', 'Invalid courseId.');
    }
    if (lessonId && !uuidPattern.test(lessonId)) {
      return fail(400, 'CLASSROOM_TUTOR_INVALID_LESSON', 'Invalid lessonId.');
    }

    const userId = authData.user.id;
    const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    const usageResult = await adminClient
      .from('learning_tutor_messages')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', userId)
      .gte('created_at', since);

    if (usageResult.error) {
      return fail(500, 'CLASSROOM_TUTOR_USAGE_FAILED', 'Unable to check tutor usage.');
    }

    const dailyCount = Number(usageResult.count ?? 0);
    if (dailyCount >= policy.dailyMessageLimit) {
      return fail(
        429,
        'CLASSROOM_TUTOR_DAILY_LIMIT',
        `Daily tutor limit reached. You can send ${policy.dailyMessageLimit} messages per day.`,
        { 'Retry-After': '3600' },
      );
    }

    const providerUrl = resolveProviderUrl();
    if (!providerUrl) {
      return fail(500, 'CLASSROOM_TUTOR_PROVIDER_URL_INVALID', 'Tutor provider URL is invalid.');
    }

    const apiKey = resolveServerEnv('TUTOR_AI_API_KEY', 'TUTOR_API_KEY');
    if (!apiKey) {
      return fail(
        503,
        'CLASSROOM_TUTOR_PROVIDER_NOT_CONFIGURED',
        'Tutor provider is not configured. Set TUTOR_AI_API_KEY (or TUTOR_API_KEY) on the server.',
      );
    }

    let providerPayload: Record<string, unknown>;
    try {
      providerPayload = await requestProviderResponse(providerUrl, apiKey, policy, prompt);
    } catch (providerError) {
      // eslint-disable-next-line no-console
      console.error('classroom_tutor_provider_error', providerError instanceof Error ? providerError.message : 'unknown');
      if (providerError instanceof Error && providerError.name === 'AbortError') {
        return fail(504, 'CLASSROOM_TUTOR_PROVIDER_TIMEOUT', 'Tutor provider timed out.');
      }
      return fail(502, 'CLASSROOM_TUTOR_PROVIDER_FAILED', 'Tutor provider request failed.');
    }

    const rawResponse = extractProviderResponse(providerPayload);
    if (!rawResponse || !rawResponse.trim()) {
      return fail(502, 'CLASSROOM_TUTOR_PROVIDER_EMPTY', 'Tutor provider returned no response.');
    }

    const response = sanitizeTutorText(rawResponse.trim(), policy.maxResponseCharacters);
    if (!response.trim()) {
      return fail(502, 'CLASSROOM_TUTOR_PROVIDER_EMPTY', 'Tutor provider returned no response.');
    }

    const tokensUsed = extractTokensUsed(providerPayload, prompt, response);
    const insertResult = await adminClient
      .from('learning_tutor_messages')
      .insert({
        user_id: userId,
        course_id: courseId,
        lesson_id: lessonId,
        prompt,
        response,
        tokens_used: tokensUsed,
        status: 'completed',
        metadata: {
          provider: 'openai_compatible',
          model: policy.model,
          dailyUsageCount: dailyCount + 1,
        },
      })
      .select('id,response,tokens_used,metadata,created_at')
      .single();

    if (insertResult.error || !insertResult.data) {
      return fail(500, 'CLASSROOM_TUTOR_SAVE_FAILED', 'Unable to save tutor response.');
    }

    const saved = insertResult.data as { id?: unknown; response?: unknown; tokens_used?: unknown };
    return createJsonResponse(200, {
      ok: true,
      id: String(saved.id),
      response: typeof saved.response === 'string' ? saved.response : response,
      tokensUsed: Number(saved.tokens_used ?? tokensUsed),
      model: policy.model,
    });
  } catch (error) {
    // eslint-disable-next-line no-console
    console.error('classroom_tutor_unhandled_error', error instanceof Error ? error.message : 'unknown');
    return fail(500, 'CLASSROOM_TUTOR_UNHANDLED', 'Unexpected error while asking the tutor.');
  }
}
