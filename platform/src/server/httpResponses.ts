type JsonPayload = Record<string, unknown>;

export function resolveRuntimeMode(): string {
  const netlifyContext = process.env.CONTEXT?.trim();
  if (netlifyContext) {
    return `netlify:${netlifyContext}`;
  }

  return process.env.NODE_ENV === 'production' ? 'production' : 'local';
}

export function createJsonResponse(statusCode: number, body: JsonPayload, extraHeaders: Record<string, string> = {}) {
  return {
    statusCode,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
      ...extraHeaders,
    },
    body: JSON.stringify(body),
  };
}

export function createErrorResponse(input: {
  statusCode: number;
  module: string;
  code: string;
  message: string;
  details?: unknown;
  runtimeMode?: string;
  extraHeaders?: Record<string, string>;
  adminAction?: string;
}) {
  const runtimeMode = input.runtimeMode ?? resolveRuntimeMode();

  return createJsonResponse(
    input.statusCode,
    {
      ok: false,
      error: input.message,
      code: input.code,
      module: input.module,
      runtimeMode,
      timestamp: new Date().toISOString(),
      ...(input.adminAction ? { adminAction: input.adminAction } : {}),
      ...(input.details !== undefined ? { details: input.details } : {}),
    },
    input.extraHeaders,
  );
}
