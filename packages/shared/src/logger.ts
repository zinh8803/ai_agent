import type { Logger } from './ports.js';

export type LogLevel = 'debug' | 'info' | 'warn' | 'error' | 'silent';

const LEVEL_PRIORITY: Record<LogLevel, number> = {
  debug: 10,
  info: 20,
  warn: 30,
  error: 40,
  silent: 100
};

const SENSITIVE_KEYS = new Set([
  'extractedText',
  'content',
  'rawContent',
  'question',
  'answer',
  'prompt',
  'authorization',
  'token',
  'secret',
  'password',
  'apiKey'
].map(key => key.toLowerCase()));

function redactMeta(meta?: Record<string, unknown>): Record<string, unknown> | undefined {
  if (!meta) {
    return undefined;
  }
  const ancestors = new WeakSet<object>();
  const redact = (value: unknown, depth: number): unknown => {
    if (typeof value === 'bigint') return value.toString();
    if (!value || typeof value !== 'object') return value;
    if (ancestors.has(value)) return '[Circular]';
    if (depth > 8) return '[Truncated]';
    ancestors.add(value);
    try {
      if (Array.isArray(value)) return value.map(item => redact(item, depth + 1));
      return Object.fromEntries(Object.entries(value).map(([key, child]) => [
        key, SENSITIVE_KEYS.has(key.toLowerCase()) ? '[REDACTED]' : redact(child, depth + 1)
      ]));
    } finally { ancestors.delete(value); }
  };
  return redact(meta, 0) as Record<string, unknown>;
}

export class ConsoleLogger implements Logger {
  private readonly minPriority: number;

  constructor(level: LogLevel = 'info') {
    this.minPriority = LEVEL_PRIORITY[level];
  }

  public debug(message: string, meta?: Record<string, unknown>): void {
    this.write('debug', message, meta);
  }

  public info(message: string, meta?: Record<string, unknown>): void {
    this.write('info', message, meta);
  }

  public warn(message: string, meta?: Record<string, unknown>): void {
    this.write('warn', message, meta);
  }

  public error(message: string, meta?: Record<string, unknown>): void {
    this.write('error', message, meta);
  }

  private write(level: Exclude<LogLevel, 'silent'>, message: string, meta?: Record<string, unknown>): void {
    if (LEVEL_PRIORITY[level] < this.minPriority) {
      return;
    }
    const safeMeta = redactMeta(meta);
    const line = safeMeta
      ? `[${new Date().toISOString()}] [${level.toUpperCase()}] ${message} ${JSON.stringify(safeMeta)}`
      : `[${new Date().toISOString()}] [${level.toUpperCase()}] ${message}`;

    if (level === 'error' || level === 'warn') {
      console.error(line);
    } else {
      console.log(line);
    }
  }
}

export class NoopLogger implements Logger {
  public debug(): void {}
  public info(): void {}
  public warn(): void {}
  public error(): void {}
}
