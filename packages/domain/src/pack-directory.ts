import { lstat, readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { ValidationError } from '@zinh8803/shared';
import {
  PACK_LIMITS,
  createDomainPackArchive,
  validateDomainPack,
  validatePackPath
} from './domain-pack.js';

/** Packages an explicit local directory, rejecting symlinks rather than following them. */
export async function createDomainPackFromDirectory(directory: string): Promise<Uint8Array> {
  const root = path.resolve(directory);
  if ((await lstat(root)).isSymbolicLink())
    throw new ValidationError('Pack directory must not be a symlink');
  const files = new Map<string, Uint8Array>();
  let total = 0;
  let entries = 0;
  const visit = async (relative: string): Promise<void> => {
    for (const entry of await readdir(path.join(root, relative), { withFileTypes: true })) {
      if (++entries > PACK_LIMITS.entries) throw new ValidationError('Too many pack entries');
      const name = relative ? `${relative}/${entry.name}` : entry.name;
      validatePackPath(name);
      if (entry.isSymbolicLink()) throw new ValidationError('Pack symlinks are forbidden');
      if (entry.isDirectory()) await visit(name);
      else if (entry.isFile()) {
        const file = path.join(root, name);
        const info = await lstat(file);
        total += info.size;
        if (info.size > PACK_LIMITS.fileBytes || total > PACK_LIMITS.expandedBytes)
          throw new ValidationError('Pack size limit exceeded');
        files.set(name, await readFile(file));
      } else throw new ValidationError('Pack special files are forbidden');
    }
  };
  await visit('');
  const archive = await createDomainPackArchive(files);
  await validateDomainPack(archive);
  return archive;
}
