import { expect, it, vi } from 'vitest';
import mammoth from 'mammoth';
import { DocxDocumentLoader } from './loaders.js';

it('rejects excessive DOCX expansion before invoking Mammoth on direct imports', async () => {
  const convert = vi.spyOn(mammoth, 'convertToHtml').mockResolvedValue({ value: '<p>unsafe archive accepted</p>', messages: [] });
  try {
    const compressed = Buffer.from('UEsDBBQAAAAIAMZSiF3Xn4oFcwAAAKCGAQARAAAAd29yZC9kb2N1bWVudC54bWztwTEBAAAAwqBs61/KGh5AAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAK8GUEsBAhQDFAAAAAgAxlKIXdefigVzAAAAoIYBABEAAAAAAAAAAAAAAIABAAAAAHdvcmQvZG9jdW1lbnQueG1sUEsFBgAAAAABAAEAPwAAAKIAAAAAAA==', 'base64');
    await expect(new DocxDocumentLoader().parse(compressed, 'compressed.docx')).rejects.toThrow(/compression|expansion/);
    expect(convert).not.toHaveBeenCalled();
  } finally { convert.mockRestore(); }
});
