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
  'password'
]);

function redactMeta(meta?: Record<string, unknown>): Record<string, unknown> | undefined {
  if (!meta) {
    return undefined;
  }
  const safe: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(meta)) {
    if (SENSITIVE_KEYS.has(key)) {
      safe[key] = '[REDACTED]';
    } else {
      safe[key] = value;
    }
  }
  return safe;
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
