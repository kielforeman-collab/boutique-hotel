/**
 * Structured logger — the single logging surface for src/.
 *
 * No dependency, isomorphic (safe in server and client components).
 * Production emits one JSON line per call so a log drain can parse it
 * later without touching call sites; development prints human-readable.
 *
 * Usage: logger.error("Square charge error", { error: err });
 * Error instances in context are serialized with name/message/stack.
 */

export type LogLevel = "error" | "warn" | "info";
export type LogContext = Record<string, unknown>;

function serializeValue(value: unknown): unknown {
  if (value instanceof Error) {
    return { name: value.name, message: value.message, stack: value.stack };
  }
  return value;
}

function serializeContext(context: LogContext): LogContext {
  const out: LogContext = {};
  for (const [key, value] of Object.entries(context)) {
    out[key] = serializeValue(value);
  }
  return out;
}

export function formatLogLine(
  level: LogLevel,
  message: string,
  context?: LogContext,
  now: Date = new Date()
): string {
  const entry: LogContext = {
    level,
    msg: message,
    time: now.toISOString(),
    ...(context ? serializeContext(context) : {}),
  };
  try {
    return JSON.stringify(entry);
  } catch {
    // Circular context: keep the line, drop the unserializable payload.
    return JSON.stringify({
      level,
      msg: message,
      time: entry.time,
      context: "[unserializable]",
    });
  }
}

function log(level: LogLevel, message: string, context?: LogContext): void {
  const write =
    level === "error"
      ? console.error
      : level === "warn"
        ? console.warn
        : console.info;
  if (process.env.NODE_ENV === "production") {
    write(formatLogLine(level, message, context));
  } else if (context && Object.keys(context).length > 0) {
    write(`[${level}] ${message}`, serializeContext(context));
  } else {
    write(`[${level}] ${message}`);
  }
}

export const logger = {
  error(message: string, context?: LogContext): void {
    log("error", message, context);
  },
  warn(message: string, context?: LogContext): void {
    log("warn", message, context);
  },
  info(message: string, context?: LogContext): void {
    log("info", message, context);
  },
};
