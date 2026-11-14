/**
 * The one logger of the front end, on the server (route handlers, server actions) and in the browser.
 *
 * - Server: one JSON object per line on stdout/stderr, in the same shape as the API's log files (`@t`, `@l`,
 *   `@m`, `CorrelationId`, `Application`), so both can be loaded into the same search tool and joined on the
 *   correlation id.
 * - Browser: the console, filtered by level (warnings and errors in a production build).
 * - Everywhere: values whose key names a secret (password, token, authorization, cookie…) are redacted, e-mail
 *   addresses are masked, JSON Web Tokens are removed, long strings are truncated and line breaks escaped. The
 *   same rules as the API's SensitiveDataEnricher.
 *
 * Use structured context rather than string building: `logger.error('Upload failed', { documentId, status })`.
 */

export type LogLevel = 'debug' | 'info' | 'warn' | 'error';

export const CORRELATION_HEADER = 'x-correlation-id';

const LEVELS: Record<LogLevel, number> = { debug: 10, info: 20, warn: 30, error: 40 };
const SERILOG_LEVEL: Record<LogLevel, string> = {
  debug: 'Debug',
  info: 'Information',
  warn: 'Warning',
  error: 'Error',
};

const REDACTED = '***REDACTED***';
const MAX_STRING = 2000;
const MAX_DEPTH = 5;
const SENSITIVE_KEY = /pass(word|wd)?|pwd|secret|token|authorization|cookie|api[-_]?key|connectionstring|privatekey/i;
const EMAIL = /([A-Za-z0-9._%+-])[A-Za-z0-9._%+-]*@([A-Za-z0-9.-]+\.[A-Za-z]{2,})/g;
const JWT = /eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g;
const BEARER = /\bBearer\s+[A-Za-z0-9_\-.=+/]+/gi;
const CONTROL = /[\u0000-\u001f\u007f]/g;

const isServer = typeof window === 'undefined';

function configuredLevel(): LogLevel {
  const raw = (isServer ? process.env.LOG_LEVEL : process.env.NEXT_PUBLIC_LOG_LEVEL)?.toLowerCase();
  if (raw && raw in LEVELS) return raw as LogLevel;
  if (process.env.NODE_ENV === 'test') return 'warn';
  if (process.env.NODE_ENV === 'production') return isServer ? 'info' : 'warn';
  return 'debug';
}

export function sanitizeString(value: string): string {
  let s = value.length > MAX_STRING ? `${value.slice(0, MAX_STRING)}…[truncated]` : value;
  s = s.replace(JWT, '[JWT REDACTED]').replace(BEARER, `Bearer ${REDACTED}`).replace(EMAIL, '$1***@$2');
  return s.replace(CONTROL, c => (c === '\n' ? '\\n' : c === '\r' ? '\\r' : c === '\t' ? '\\t' : ' '));
}

function serializeError(error: Error, depth: number): Record<string, unknown> {
  const out: Record<string, unknown> = { name: error.name, message: sanitizeString(error.message) };
  // Stacks help on the server; in a production browser bundle they are minified noise
  if (error.stack && (isServer || process.env.NODE_ENV !== 'production')) out.stack = sanitizeString(error.stack);
  const extra = error as Error & { status?: unknown; digest?: unknown; cause?: unknown };
  if (extra.status !== undefined) out.status = extra.status;
  if (extra.digest !== undefined) out.digest = extra.digest;
  if (extra.cause !== undefined) out.cause = sanitize(extra.cause, depth + 1, new WeakSet());
  return out;
}

/** A copy of `value` safe to write to a log: secrets redacted, e-mails masked, bounded in size and depth. */
export function sanitize(value: unknown, depth = 0, seen: WeakSet<object> = new WeakSet()): unknown {
  if (value === null || value === undefined) return value;
  if (typeof value === 'string') return sanitizeString(value);
  if (typeof value !== 'object') return typeof value === 'function' ? '[function]' : value;
  if (seen.has(value)) return '[circular]';
  if (depth >= MAX_DEPTH) return '[…]';
  seen.add(value);
  if (value instanceof Error) return serializeError(value, depth);
  if (typeof Response !== 'undefined' && value instanceof Response)
    return { status: value.status, url: sanitizeString(value.url) };
  if (Array.isArray(value)) return value.slice(0, 50).map(v => sanitize(v, depth + 1, seen));
  const out: Record<string, unknown> = {};
  for (const [key, v] of Object.entries(value as Record<string, unknown>)) {
    out[key] = SENSITIVE_KEY.test(key) ? REDACTED : sanitize(v, depth + 1, seen);
  }
  return out;
}

export type LogContext = Record<string, unknown>;

export interface Logger {
  debug: (message: unknown, ...details: unknown[]) => void;
  info: (message: unknown, ...details: unknown[]) => void;
  warn: (message: unknown, ...details: unknown[]) => void;
  error: (message: unknown, ...details: unknown[]) => void;
  /** A logger whose every event carries `context` (e.g. `{ correlationId, route }`). */
  child: (context: LogContext) => Logger;
}

function write(level: LogLevel, base: LogContext, message: unknown, details: unknown[]): void {
  if (LEVELS[level] < LEVELS[configuredLevel()]) return;

  // `logger.error(error)` as well as `logger.error('text', error, { more })`
  const text = typeof message === 'string' ? message : message instanceof Error ? message.message : 'Log event';
  const extra = typeof message === 'string' ? details : [message, ...details];

  if (isServer) {
    const event: Record<string, unknown> = {
      '@t': new Date().toISOString(),
      '@l': SERILOG_LEVEL[level],
      '@m': sanitizeString(text),
      Application: 'SIGAO-WEB',
    };
    const context = sanitize(base) as LogContext;
    if (context.correlationId) event.CorrelationId = context.correlationId;
    for (const [k, v] of Object.entries(context)) if (k !== 'correlationId') event[k] = v;
    extra.forEach((d, i) => {
      const clean = sanitize(d);
      if (d instanceof Error) event['@x'] = clean;
      else if (clean && typeof clean === 'object' && !Array.isArray(clean)) Object.assign(event, clean);
      else event[`detail${i}`] = clean;
    });
    let line: string;
    try {
      line = JSON.stringify(event);
    } catch {
      line = JSON.stringify({ '@t': event['@t'], '@l': event['@l'], '@m': event['@m'], Application: 'SIGAO-WEB' });
    }
    // eslint-disable-next-line no-console
    (level === 'error' || level === 'warn' ? console.error : console.log)(line);
    return;
  }

  const args = [
    sanitizeString(text),
    ...(Object.keys(base).length ? [sanitize(base)] : []),
    ...extra.map(d => sanitize(d)),
  ];
  // eslint-disable-next-line no-console
  console[level](...args);
}

function create(base: LogContext): Logger {
  return {
    debug: (m, ...d) => write('debug', base, m, d),
    info: (m, ...d) => write('info', base, m, d),
    warn: (m, ...d) => write('warn', base, m, d),
    error: (m, ...d) => write('error', base, m, d),
    child: context => create({ ...base, ...context }),
  };
}

export const logger: Logger = create({});

const VALID_ID = /^[A-Za-z0-9._:-]{8,64}$/;

export function newCorrelationId(): string {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID().replace(/-/g, '')
    : `${Date.now().toString(16)}${Math.random().toString(16).slice(2, 18)}`;
}

/** The request's correlation id (set by middleware.ts on every /api call), or a new one. */
export function correlationIdOf(request: { headers: Headers }): string {
  const incoming = request.headers.get(CORRELATION_HEADER);
  return incoming && VALID_ID.test(incoming) ? incoming : newCorrelationId();
}

/** A logger for one route-handler request, and the header that carries its id on to the API. */
export function requestLogger(request: { headers: Headers; url?: string; method?: string }, route: string) {
  const correlationId = correlationIdOf(request);
  return {
    correlationId,
    log: logger.child({ correlationId, route, method: request.method }),
    correlationHeaders: { [CORRELATION_HEADER]: correlationId } as Record<string, string>,
  };
}
