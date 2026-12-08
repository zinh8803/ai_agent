import { fromBuffer, type Entry, type ZipFile } from 'yauzl';
import { ValidationError } from '@zinh8803/shared';

/** Bound both declared and actual expansion before handing a DOCX to Mammoth. */
export async function validateDocxBounds(content: Buffer): Promise<void> {
  if (content.length > 50 * 1024 * 1024) throw new ValidationError('DOCX archive exceeds 50 MiB');
  const zip = await new Promise<ZipFile>((resolve, reject) => {
    fromBuffer(content, { lazyEntries: true, validateEntrySizes: true }, (error, value) => {
      if (error || !value) reject(error ?? new Error('Invalid DOCX archive'));
      else resolve(value);
    });
  });
  await new Promise<void>((resolve, reject) => {
    let count = 0;
    let declared = 0;
    let actual = 0;
    let finished = false;
    const fail = (error: unknown) => {
      if (finished) return;
      finished = true;
      zip.close();
      reject(error);
    };
    zip.on('error', fail);
    zip.on('end', () => {
      if (finished) return;
      finished = true;
      zip.close();
      resolve();
    });
    zip.on('entry', (entry: Entry) => {
      void (async () => {
        declared += entry.uncompressedSize;
        if (++count > 512 || entry.uncompressedSize > 20 * 1024 * 1024 ||
            declared > 100 * 1024 * 1024 ||
            entry.uncompressedSize / Math.max(1, entry.compressedSize) > 200) {
          throw new ValidationError('DOCX expansion or compression ratio limit exceeded');
        }
        if (entry.isEncrypted() || ![0, 8].includes(entry.compressionMethod)) {
          throw new ValidationError('Unsupported DOCX archive encoding');
        }
        const stream = await new Promise<import('node:stream').Readable>((res, rej) => {
          zip.openReadStream(entry, (error, value) => {
            if (error || !value) rej(error ?? new Error('Invalid DOCX entry'));
            else res(value);
          });
        });
        let size = 0;
        try {
          for await (const chunk of stream) {
            size += (chunk as Buffer).length;
            actual += (chunk as Buffer).length;
            if (size > 20 * 1024 * 1024 || actual > 100 * 1024 * 1024) {
              throw new ValidationError('DOCX actual expansion limit exceeded');
            }
          }
        } finally { stream.destroy(); }
      })().then(() => { if (!finished) zip.readEntry(); }).catch(fail);
    });
    zip.readEntry();
  });
}
