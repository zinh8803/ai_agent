import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  ChunkingConfigSchema,
  CreateAgentSchema,
  UpdateAgentSchema,
  DomainPackPoliciesSchema,
  DeterministicTokenCounter,
  OllamaUnavailableError,
  SecurityError,
  resolveSafeChildPath,
  sanitizeFilename,
  sha256Hex
} from './index.js';

describe('@zinh8803/shared', () => {
  it('estimates tokens deterministically for Vietnamese and English text', () => {
    const counter = new DeterministicTokenCounter();
    const viText = 'Hệ thống AI chạy hoàn toàn cục bộ trên máy tính cá nhân của người dùng.';
    const enText = 'Local knowledge AI agent runtime powered by SQLite and Ollama.';

    const viTokens = counter.countTokens(viText);
    const enTokens = counter.countTokens(enText);

    expect(viTokens).toBeGreaterThan(10);
    expect(enTokens).toBeGreaterThan(8);
    expect(counter.countTokens('')).toBe(0);

    const truncated = counter.truncateToTokens(viText, 6);
    expect(counter.countTokens(truncated)).toBeLessThanOrEqual(6);
    expect(truncated.length).toBeGreaterThan(0);
  });

  it('blocks path traversal attacks on Windows and POSIX paths', () => {
    const baseDir = path.resolve('d:/laragon/www/agents/.lka-data/files');
    const safe = resolveSafeChildPath(baseDir, 'kb-1/doc.md');
    expect(safe.startsWith(baseDir)).toBe(true);

    expect(() => resolveSafeChildPath(baseDir, '../secret.txt')).toThrow(SecurityError);
    expect(() => resolveSafeChildPath(baseDir, '..\\..\\Windows\\System32')).toThrow(SecurityError);
    expect(() => resolveSafeChildPath(baseDir, 'sub/../../../etc/passwd')).toThrow(SecurityError);
    expect(() => resolveSafeChildPath(baseDir, 'bad\0file.txt')).toThrow(SecurityError);
  });

  it('sanitizes unsafe filenames and computes sha256', () => {
    expect(sanitizeFilename('../nested/my:doc?.md')).toBe('my_doc_.md');
    expect(sha256Hex('hello')).toBe(
      '2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824'
    );
  });

  it('validates agent and chunking schemas with strict defaults', () => {
    const agent = CreateAgentSchema.parse({
      name: 'Yii2 Expert',
      knowledgeBaseId: 'kb-123'
    });
    expect(agent.model).toBe('qwen3:4b');
    expect(agent.strictDomainMode).toBe(true);
    expect(agent.requireCitations).toBe(true);

    expect(() =>
      ChunkingConfigSchema.parse({ chunkSizeTokens: 128, chunkOverlapTokens: 128 })
    ).toThrow();
  });

  it('includes actionable user guidance on OllamaUnavailableError', () => {
    const err = new OllamaUnavailableError('http://127.0.0.1:11434');
    expect(err.code).toBe('OLLAMA_UNAVAILABLE');
    expect(err.userGuidance).toContain('ollama serve');
  });
});


it('keeps omitted update fields and domain pack policies absent', () => {
  expect(UpdateAgentSchema.parse({ name: 'Renamed' })).toEqual({ name: 'Renamed' });
  expect(UpdateAgentSchema.parse({})).toEqual({});
  expect(DomainPackPoliciesSchema.parse({})).toEqual({});
  expect(DomainPackPoliciesSchema.parse({ mode: 'lite' })).toEqual({ mode: 'lite' });
});
