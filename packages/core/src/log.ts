/**
 * Structured JSON logging with request-scoped fields and two-sided redaction.
 *
 * The logger is the only approved way to emit an operational line in the API and
 * the worker. Every field passes through `redact` before serialization, so a secret
 * cannot reach a log by being placed under the wrong key, and a credential-shaped
 * value cannot reach it by being placed under a harmless one.
 */

export type LogLevel = "debug" | "info" | "warn" | "error";

export type LogFields = Record<string, unknown>;

export type LogLine = {
  ts: string;
  level: LogLevel;
  msg: string;
  [field: string]: unknown;
};

export type Logger = {
  readonly level: LogLevel;
  log(level: LogLevel, msg: string, fields?: LogFields): void;
  debug(msg: string, fields?: LogFields): void;
  info(msg: string, fields?: LogFields): void;
  warn(msg: string, fields?: LogFields): void;
  error(msg: string, fields?: LogFields): void;
};

export type LoggerOptions = {
  level?: LogLevel;
  /** Receives one finished line per call. Tests inject a collector. */
  sink?: (line: LogLine) => void;
  now?: () => string;
};

const LEVEL_ORDER: Record<LogLevel, number> = {
  debug: 10,
  info: 20,
  warn: 30,
  error: 40,
};

/**
 * Keys whose value is a credential, a connection string, or identity material.
 * Matching is deliberately broad: a false positive masks a harmless value, a false
 * negative leaks a secret.
 */
const SECRET_KEY =
  /(pass(word|phrase)?|secret|token|api[-_]?key|authorization|cookie|private[-_]?key|credential|dsn|database[-_]?url|connection[-_]?string|session[-_]?secret)/i;

const MAX_DEPTH = 6;

type TextRule = { pattern: RegExp; replace: string | ((match: string, ...groups: string[]) => string) };

const TEXT_RULES: TextRule[] = [
  // PEM blocks before anything else: they contain newlines and base64 that other
  // rules would otherwise partially rewrite.
  { pattern: /-----BEGIN [A-Z ]+-----[\s\S]*?-----END [A-Z ]+-----/g, replace: "[REDACTED:pem]" },
  { pattern: /\bxkeysib-[A-Za-z0-9-]{8,}\b/g, replace: "[REDACTED:key]" },
  {
    pattern: /\beyJ[A-Za-z0-9_-]{6,}\.[A-Za-z0-9_-]{6,}\.[A-Za-z0-9_-]{6,}\b/g,
    replace: "[REDACTED:jwt]",
  },
  { pattern: /\bBearer\s+[A-Za-z0-9._~+/=-]{8,}/gi, replace: "Bearer [REDACTED]" },
  {
    pattern: /([a-z][a-z0-9+.-]*:\/\/)([^/\s:@]+):([^/\s@]+)@/gi,
    replace: (_match, scheme) => `${scheme}[REDACTED]@`,
  },
  {
    pattern: /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g,
    replace: (match) => `***@${match.slice(match.indexOf("@") + 1)}`,
  },
];

/** Masks credential-shaped substrings and email local parts inside one string. */
export function redactString(value: string): string {
  let out = value;
  for (const rule of TEXT_RULES) {
    out =
      typeof rule.replace === "function"
        ? out.replace(rule.pattern, rule.replace)
        : out.replace(rule.pattern, rule.replace);
  }
  return out;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (typeof value !== "object" || value === null) return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

/**
 * Returns a redacted copy. The input is never mutated, a cycle is replaced with a
 * marker rather than throwing, and unknown leaf types are rendered as strings.
 */
export function redact(value: unknown, depth = 0, seen: WeakSet<object> = new WeakSet()): unknown {
  if (depth > MAX_DEPTH) return "[REDACTED:depth]";
  if (value === null || value === undefined) return value;

  const type = typeof value;
  if (type === "string") return redactString(value as string);
  if (type === "number" || type === "boolean") return value;
  if (type === "bigint") return (value as bigint).toString();
  if (type === "function" || type === "symbol") return "[REDACTED:unserializable]";

  if (value instanceof Date) return value.toISOString();
  if (value instanceof Error) {
    return { name: value.name, message: redactString(value.message) };
  }

  const object = value as object;
  if (seen.has(object)) return "[REDACTED:cycle]";
  seen.add(object);

  if (Array.isArray(value)) {
    return value.map((item) => redact(item, depth + 1, seen));
  }

  if (isPlainObject(value)) {
    const out: Record<string, unknown> = {};
    for (const [key, item] of Object.entries(value)) {
      out[key] = SECRET_KEY.test(key) ? "[REDACTED]" : redact(item, depth + 1, seen);
    }
    return out;
  }

  // Map, Set, Buffer, class instances: not part of the log vocabulary.
  return "[REDACTED:object]";
}

/** Builds the finished line; exported so a non-standard sink can reuse it. */
export function buildLine(
  now: () => string,
  level: LogLevel,
  msg: string,
  fields: LogFields = {},
): LogLine {
  const redacted = redact(fields) as Record<string, unknown>;
  return { ts: now(), level, msg: redactString(msg), ...redacted };
}

/**
 * Creates a level-gated logger. The sink receives a plain object; the default sink
 * writes one JSON line to stdout, which Docker captures under the rotation policy.
 */
export function createLogger(options: LoggerOptions = {}): Logger {
  const threshold = LEVEL_ORDER[options.level ?? "info"];
  const now = options.now ?? ((): string => new Date().toISOString());
  const sink =
    options.sink ??
    ((line: LogLine): void => {
      process.stdout.write(`${JSON.stringify(line)}\n`);
    });

  const emit = (level: LogLevel, msg: string, fields: LogFields = {}): void => {
    if (LEVEL_ORDER[level] < threshold) return;
    try {
      sink(buildLine(now, level, msg, fields));
    } catch {
      // Logging must never take the caller down.
    }
  };

  return {
    level: options.level ?? "info",
    log: emit,
    debug: (msg, fields) => emit("debug", msg, fields),
    info: (msg, fields) => emit("info", msg, fields),
    warn: (msg, fields) => emit("warn", msg, fields),
    error: (msg, fields) => emit("error", msg, fields),
  };
}

/** A logger that discards everything; used where logging is optional. */
export const nullLogger: Logger = {
  level: "error",
  log: () => undefined,
  debug: () => undefined,
  info: () => undefined,
  warn: () => undefined,
  error: () => undefined,
};

const LEVELS = new Set<LogLevel>(["debug", "info", "warn", "error"]);

/** `DPA_LOG_LEVEL` with a safe fallback; an unknown value is not a startup failure. */
export function logLevelFromEnv(raw: string | undefined): LogLevel {
  const value = raw?.trim().toLowerCase();
  return value !== undefined && LEVELS.has(value as LogLevel) ? (value as LogLevel) : "info";
}
