import { fromBuffer, type Entry, type ZipFile } from 'yauzl';
import { ZipFile as ZipWriter } from 'yazl';
import { valid, validRange, satisfies } from 'semver';
import { z } from 'zod';
import {
  DomainPackManifestSchema,
  DomainPackPoliciesSchema,
  RUNTIME_VERSION,
  ValidationError,
  type DomainPackManifest
} from '@zinh8803/shared';

export const PACK_LIMITS = Object.freeze({
  archiveBytes: 50 * 1024 * 1024,
  expandedBytes: 100 * 1024 * 1024,
  fileBytes: 20 * 1024 * 1024,
  entries: 512,
  compressionRatio: 200
});
export interface ValidatedDomainPack {
  manifest: DomainPackManifest;
  instructions: string;
  policies: z.output<typeof DomainPackPoliciesSchema>;
  glossary: Array<{ term: string; definition: string }>;
  documents: Array<{ filename: string; content: Uint8Array }>;
}
function invalid(message: string): never {
  throw new ValidationError(`Domain Pack: ${message}`);
}
/** Portable archive paths. No extraction to arbitrary filesystem paths is ever performed. */
export function validatePackPath(name: string): string {
  if (
    name.length > 240 ||
    name.normalize('NFC') !== name ||
    /[\\:]/u.test(name) ||
    [...name].some((char) => char.charCodeAt(0) < 32 || char.charCodeAt(0) === 127) ||
    name.startsWith('/')
  )
    invalid('unsafe path');
  const parts = name.replace(/\/$/u, '').split('/');
  if (
    parts.some(
      (part) =>
        !part ||
        part === '.' ||
        part === '..' ||
        /[. ]$/u.test(part) ||
        /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/iu.test(part)
    )
  )
    invalid('unsafe path');
  return name;
}
async function readZip(data: Uint8Array, signal?: AbortSignal): Promise<Map<string, Buffer>> {
  signal?.throwIfAborted();
  if (data.byteLength > PACK_LIMITS.archiveBytes) invalid('archive exceeds 50 MiB');
  const zip = await new Promise<ZipFile>((resolve, reject) =>
    fromBuffer(
      Buffer.from(data),
      {
        lazyEntries: true,
        validateEntrySizes: true,
        strictFileNames: true
      },
      (error, value) =>
        error || !value ? reject(error ?? new Error('Invalid ZIP')) : resolve(value)
    )
  );
  return new Promise((resolve, reject) => {
    const files = new Map<string, Buffer>();
    const names = new Set<string>();
    let declared = 0;
    let actual = 0;
    let count = 0;
    let finished = false;
    const cleanup = () => signal?.removeEventListener('abort', aborted);
    const fail = (error: unknown) => {
      if (finished) return;
      finished = true;
      cleanup();
      zip.close();
      reject(error);
    };
    const aborted = () => fail(signal?.reason ?? new Error('Cancelled'));
    signal?.addEventListener('abort', aborted, { once: true });
    zip.on('error', fail);
    zip.on('end', () => {
      if (!finished) {
        finished = true;
        cleanup();
        zip.close();
        resolve(files);
      }
    });
    zip.on('entry', (entry: Entry) => {
      void (async () => {
        signal?.throwIfAborted();
        const name = validatePackPath(entry.fileName);
        if (++count > PACK_LIMITS.entries || zip.entryCount > PACK_LIMITS.entries)
          invalid('too many entries');
        const key = name.replace(/\/$/u, '').toLowerCase();
        if (names.has(key)) invalid('duplicate or case-colliding path');
        names.add(key);
        const mode = (entry.externalFileAttributes >>> 16) & 0xf000;
        if (mode !== 0 && mode !== 0x8000 && mode !== 0x4000)
          invalid('links and special files are forbidden');
        if (entry.isEncrypted() || ![0, 8].includes(entry.compressionMethod))
          invalid('unsupported ZIP encoding');
        declared += entry.uncompressedSize;
        if (
          entry.uncompressedSize > PACK_LIMITS.fileBytes ||
          declared > PACK_LIMITS.expandedBytes ||
          entry.uncompressedSize / Math.max(1, entry.compressedSize) > PACK_LIMITS.compressionRatio
        )
          invalid('expanded size or compression ratio limit exceeded');
        if (name.endsWith('/')) {
          if (entry.uncompressedSize) invalid('directory has content');
          return;
        }
        const stream = await new Promise<import('node:stream').Readable>((res, rej) =>
          zip.openReadStream(entry, (error, value) =>
            error || !value ? rej(error ?? new Error('ZIP stream unavailable')) : res(value)
          )
        );
        const chunks: Buffer[] = [];
        let size = 0;
        const stop = () => stream.destroy(new Error('Cancelled'));
        signal?.addEventListener('abort', stop, { once: true });
        try {
          for await (const chunk of stream) {
            signal?.throwIfAborted();
            const bytes = Buffer.from(chunk as Uint8Array);
            size += bytes.length;
            actual += bytes.length;
            if (size > PACK_LIMITS.fileBytes || actual > PACK_LIMITS.expandedBytes)
              invalid('actual expanded size limit exceeded');
            chunks.push(bytes);
          }
        } finally {
          signal?.removeEventListener('abort', stop);
          stream.destroy();
        }
        if (size !== entry.uncompressedSize) invalid('ZIP entry size mismatch');
        files.set(name, Buffer.concat(chunks));
      })()
        .then(() => {
          if (!finished) zip.readEntry();
        })
        .catch(fail);
    });
    if (signal?.aborted) aborted();
    else zip.readEntry();
  });
}
export async function validateDomainPack(
  data: Uint8Array,
  signal?: AbortSignal
): Promise<ValidatedDomainPack> {
  try {
    const files = await readZip(data, signal);
    const text = (name: string) => {
      const value = files.get(name);
      if (!value) invalid(`missing ${name}`);
      if (value.byteLength > 1024 * 1024) invalid('metadata exceeds 1 MiB');
      return new TextDecoder('utf-8', { fatal: true }).decode(value);
    };
    const manifest = DomainPackManifestSchema.parse(JSON.parse(text('manifest.json')));
    if (
      !valid(manifest.version) ||
      !validRange(manifest.runtimeCompatibility) ||
      !satisfies(RUNTIME_VERSION, manifest.runtimeCompatibility)
    )
      invalid('invalid version or incompatible runtime');
    validatePackPath(manifest.knowledgeDirectory);
    validatePackPath(manifest.instructionsPath);
    if (
      manifest.knowledgeDirectory.endsWith('/') ||
      manifest.instructionsPath.endsWith('/') ||
      !manifest.instructionsPath.endsWith('.md')
    )
      invalid('invalid manifest paths');
    const instructions = z.string().trim().min(1).max(16000).parse(text(manifest.instructionsPath));
    if (!text('LICENSE').trim()) invalid('LICENSE is empty');
    const policies = DomainPackPoliciesSchema.parse({
      ...manifest.defaultPolicies,
      ...(files.has('policies.json')
        ? DomainPackPoliciesSchema.parse(JSON.parse(text('policies.json')))
        : {})
    });
    const glossary = files.has('glossary.json')
      ? z
          .array(
            z
              .object({
                term: z.string().trim().min(1).max(200),
                definition: z.string().trim().min(1).max(4000)
              })
              .strict()
          )
          .max(1000)
          .parse(JSON.parse(text('glossary.json')))
      : [];
    const reserved = new Set([
      'manifest.json',
      manifest.instructionsPath,
      'LICENSE',
      'policies.json',
      'glossary.json'
    ]);
    const documents: ValidatedDomainPack['documents'] = [];
    for (const [name, content] of files) {
      if (reserved.has(name)) continue;
      if (
        !name.startsWith(`${manifest.knowledgeDirectory}/`) ||
        !/\.(txt|md|pdf|docx|json|csv|html)$/iu.test(name)
      )
        invalid(`file is outside the knowledge allowlist: ${name}`);
      if (!content.byteLength) invalid('empty knowledge file');
      // DOCX is itself a ZIP: apply the same expansion bounds before handing it to the parser.
      if (/\.docx$/iu.test(name)) await readZip(content, signal);
      documents.push({ filename: name, content });
    }
    if (!documents.length) invalid('knowledge directory is empty');
    return { manifest, instructions, policies, glossary, documents };
  } catch (error) {
    if (signal?.aborted) throw signal.reason;
    if (error instanceof ValidationError) throw error;
    invalid(error instanceof Error ? error.message : 'invalid archive');
  }
}
/** Build a portable archive from caller-owned files; import always validates the result again. */
export async function createDomainPackArchive(
  files: ReadonlyMap<string, Uint8Array>
): Promise<Uint8Array> {
  const zip = new ZipWriter();
  const chunks: Buffer[] = [];
  const result = new Promise<Uint8Array>((resolve, reject) => {
    zip.on('error', reject);
    zip.outputStream.on('error', reject);
    zip.outputStream.on('data', (chunk: Buffer) => chunks.push(chunk));
    zip.outputStream.on('end', () => resolve(Buffer.concat(chunks)));
  });
  for (const [name, data] of files)
    zip.addBuffer(Buffer.from(data), validatePackPath(name), { compress: false });
  zip.end();
  return result;
}
