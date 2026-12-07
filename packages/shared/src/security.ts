import crypto from 'node:crypto';
import path from 'node:path';
import { SecurityError } from './errors.js';

/** Built-in providers must never send documents or questions to a remote endpoint. */
export function normalizeLocalOllamaUrl(value: string): string {
  let url: URL;
  try { url = new URL(value); } catch { throw new SecurityError('Invalid local Ollama URL.'); }
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password ||
      url.search || url.hash || url.pathname !== '/' ||
      !['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)) {
    throw new SecurityError('Ollama must use a loopback URL (127.0.0.1, localhost or [::1]) without credentials, path, query or fragment.');
  }
  // Avoid DNS/hosts-file resolution of localhost.
  if (url.hostname === 'localhost') url.hostname = '127.0.0.1';
  return url.origin;
}

export function normalizeTextNfc(input: string): string {
  return input.normalize('NFC');
}

export function sha256Hex(content: Buffer | string): string {
  return crypto.createHash('sha256').update(content).digest('hex');
}

export function generateId(): string {
  return crypto.randomUUID();
}

export function nowIso(): string {
  return new Date().toISOString();
}

/**
 * Safely resolves a child path inside baseDir, throwing SecurityError on any path traversal
 * (including `..`, UNC jumps, drive letter switches on Windows, or null bytes).
 */
export function resolveSafeChildPath(baseDir: string, relativeTarget: string): string {
  if (relativeTarget.includes('\0')) {
    throw new SecurityError('Null byte detected in file path.');
  }

  const resolvedBase = path.resolve(baseDir);
  const resolvedTarget = path.resolve(resolvedBase, relativeTarget);
  const relative = path.relative(resolvedBase, resolvedTarget);

  if (
    relative === '' ||
    relative.startsWith('..') ||
    path.isAbsolute(relative)
  ) {
    throw new SecurityError('Path traversal outside allowed storage directory is forbidden.', {
      relativeTarget
    });
  }

  return resolvedTarget;
}

export function sanitizeFilename(rawName: string): string {
  const rawBase = path.basename(rawName);
  let cleaned = '';
  for (let i = 0; i < rawBase.length; i++) {
    const ch = rawBase[i]!;
    const code = ch.charCodeAt(0);
    if (code <= 0x1f || '<>:"/\\|?*'.includes(ch)) {
      cleaned += '_';
    } else {
      cleaned += ch;
    }
  }
  const base = cleaned.trim();
  if (!base || base === '.' || base === '..') {
    throw new SecurityError('Invalid file name.');
  }
  return base;
}
