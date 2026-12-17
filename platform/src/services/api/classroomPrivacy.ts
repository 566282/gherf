export const CLASSROOM_TELEMETRY_MAX_STRING_LENGTH = 512;
export const CLASSROOM_TELEMETRY_MAX_DEPTH = 6;
export const CLASSROOM_TELEMETRY_MAX_ITEMS = 50;
export const CLASSROOM_TELEMETRY_MAX_BYTES = 16384;

const REDACTED_VALUE = '[redacted]';
const REDACTED_EMAIL = '[redacted-email]';
const REDACTED_PHONE = '[redacted-phone]';
const REDACTED_DEPTH = '[redacted-depth]';
const REDACTED_KEY_PLACEHOLDERS = new Set([REDACTED_VALUE, REDACTED_EMAIL, REDACTED_PHONE, REDACTED_DEPTH]);

const CONTROL_CHARS = /[\u0000-\u001f\u007f]/g;
const CONTROL_CHARS_KEEP_WHITESPACE = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g;
const EMAIL_PATTERN = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
const PHONE_PATTERN = /(?:\+?\d{1,3}[ .-]?)?(?:\(\d{3}\)|\d{3})[ .-]?\d{3}[ .-]?\d{4}/g;

const SENSITIVE_KEY_EXACT = new Set([
  'email', 'emailaddress', 'useremail', 'contactemail',
  'phone', 'phonenumber', 'telephone', 'mobile', 'mobilenumber',
  'fullname', 'firstname', 'lastname', 'username', 'displayname',
  'dateofbirth', 'dob', 'ssn', 'socialsecuritynumber', 'nationalid',
  'passport', 'passportnumber', 'address', 'homeaddress', 'streetaddress',
  'ip', 'ipaddress', 'clientip', 'remoteip', 'ipv4', 'ipv6',
  'latitude', 'longitude', 'lat', 'lng', 'geolocation', 'gps', 'location',
  'token', 'accesstoken', 'refreshtoken', 'apitoken', 'sessiontoken', 'authtoken',
  'password', 'secret', 'authorization', 'cookie',
  'devicefingerprint', 'fingerprint', 'userid', 'profileid',
]);

const SENSITIVE_KEY_FRAGMENTS = [
  'email', 'phone', 'mobile', 'password', 'secret', 'passport', 'address',
  'fingerprint', 'authorization', 'cookie', 'ssn', 'dateofbirth', 'nationalid', 'geolocation',
];

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function normalizeTelemetryKey(key: string): string {
  return key.toLowerCase().replace(/[^a-z0-9]/g, '');
}

export function isSensitiveTelemetryKey(key: string): boolean {
  if (REDACTED_KEY_PLACEHOLDERS.has(key.trim())) return false;
  const normalized = normalizeTelemetryKey(key);
  if (!normalized) return true;
  if (SENSITIVE_KEY_EXACT.has(normalized)) return true;
  if (SENSITIVE_KEY_FRAGMENTS.some((fragment) => normalized.includes(fragment))) return true;
  return normalized.includes('token');
}

function resolveTextLimit(maxLength: number): number {
  return Number.isFinite(maxLength) && maxLength > 0
    ? Math.floor(maxLength)
    : CLASSROOM_TELEMETRY_MAX_STRING_LENGTH;
}

function redactTextPatterns(value: string): string {
  return value
    .replace(EMAIL_PATTERN, REDACTED_EMAIL)
    .replace(PHONE_PATTERN, REDACTED_PHONE);
}

export function sanitizeTelemetryText(
  value: string,
  maxLength = CLASSROOM_TELEMETRY_MAX_STRING_LENGTH,
): string {
  const limit = resolveTextLimit(maxLength);
  return redactTextPatterns(value.replace(CONTROL_CHARS, '')).slice(0, limit);
}

export function sanitizeTutorText(value: string, maxLength: number): string {
  const limit = resolveTextLimit(maxLength);
  const normalized = value
    .replace(/\r\n?/g, '\n')
    .replace(CONTROL_CHARS_KEEP_WHITESPACE, '');
  return redactTextPatterns(normalized).slice(0, limit);
}

function sanitizeTelemetryValue(value: unknown, depth: number): unknown {
  if (depth > CLASSROOM_TELEMETRY_MAX_DEPTH) {
    return REDACTED_DEPTH;
  }

  if (value === null) return null;
  if (typeof value === 'string') return sanitizeTelemetryText(value);
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value === 'boolean') return value;

  if (Array.isArray(value)) {
    return value
      .slice(0, CLASSROOM_TELEMETRY_MAX_ITEMS)
      .map((item) => sanitizeTelemetryValue(item, depth + 1));
  }

  if (isRecord(value)) {
    const sanitized: Record<string, unknown> = {};
    for (const [key, entry] of Object.entries(value)) {
      if (key === '__proto__' || key === 'constructor' || key === 'prototype') continue;
      if (!normalizeTelemetryKey(key)) continue;
      const sanitizedKey = sanitizeTelemetryText(key);
      if (sanitizedKey === '__proto__' || sanitizedKey === 'constructor' || sanitizedKey === 'prototype') continue;
      sanitized[sanitizedKey] = isSensitiveTelemetryKey(key) ? REDACTED_VALUE : sanitizeTelemetryValue(entry, depth + 1);
    }
    return sanitized;
  }

  return null;
}

export function sanitizeClassroomTelemetryPayload(payload: Record<string, unknown>): Record<string, unknown> {
  const sanitized = sanitizeTelemetryValue(payload, 0);
  return isRecord(sanitized) ? sanitized : {};
}

export function sanitizeClassroomTelemetrySource(source?: string): string {
  const sanitized = sanitizeTelemetryText(String(source ?? '').trim())
    .replace(/[^A-Za-z0-9_.:-]/g, '')
    .slice(0, 64);

  return sanitized || 'web';
}

export function assertClassroomTelemetryPayloadSize(
  payload: Record<string, unknown>,
  maxBytes = CLASSROOM_TELEMETRY_MAX_BYTES,
): void {
  const bytes = new TextEncoder().encode(JSON.stringify(payload)).length;
  if (bytes > maxBytes) {
    throw new Error(`Classroom telemetry payload is too large. Maximum size is ${maxBytes} bytes.`);
  }
}
