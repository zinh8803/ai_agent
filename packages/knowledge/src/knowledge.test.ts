import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  DuplicateDocumentError,
  type EmbeddingOptions,
  type EmbeddingProvider,
  type EmbeddingResult,
  ValidationError
} from '@zinh8803/shared';
import { LocalFileStorage, SqliteDatabaseManager } from '@zinh8803/storage';
import {
  BackgroundIndexingQueue,
  ChunkingEngine,
  CsvDocumentLoader,
  DocumentIngestionService,
  DocxDocumentLoader,
  HtmlDocumentLoader,
  JsonDocumentLoader,
  MarkdownDocumentLoader,
  PdfDocumentLoader,
  detectTextLanguage
} from './index.js';

/** Builds a valid, uncompressed ZIP buffer (store method 0) for testing real .docx parsing via mammoth */
function createUncompressedZip(entries: Array<{ name: string; content: string }>): Buffer {
  const localParts: Buffer[] = [];
  const centralParts: Buffer[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBuf = Buffer.from(entry.name, 'utf8');
    const dataBuf = Buffer.from(entry.content, 'utf8');
    const crc = zlib.crc32(dataBuf);

    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0);
    localHeader.writeUInt16LE(20, 4);
    localHeader.writeUInt16LE(0, 6);
    localHeader.writeUInt16LE(0, 8); // store (uncompressed)
    localHeader.writeUInt16LE(0, 10);
    localHeader.writeUInt16LE(0, 12);
    localHeader.writeUInt32LE(crc, 14);
    localHeader.writeUInt32LE(dataBuf.length, 18);
    localHeader.writeUInt32LE(dataBuf.length, 22);
    localHeader.writeUInt16LE(nameBuf.length, 26);
    localHeader.writeUInt16LE(0, 28);

    localParts.push(localHeader, nameBuf, dataBuf);

    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(0x02014b50, 0);
    centralHeader.writeUInt16LE(20, 4);
    centralHeader.writeUInt16LE(20, 6);
    centralHeader.writeUInt16LE(0, 8);
    centralHeader.writeUInt16LE(0, 10);
    centralHeader.writeUInt16LE(0, 12);
    centralHeader.writeUInt16LE(0, 14);
    centralHeader.writeUInt32LE(crc, 16);
    centralHeader.writeUInt32LE(dataBuf.length, 20);
    centralHeader.writeUInt32LE(dataBuf.length, 24);
    centralHeader.writeUInt16LE(nameBuf.length, 28);
    centralHeader.writeUInt16LE(0, 30);
    centralHeader.writeUInt16LE(0, 32);
    centralHeader.writeUInt16LE(0, 34);
    centralHeader.writeUInt16LE(0, 36);
    centralHeader.writeUInt32LE(0, 38);
    centralHeader.writeUInt32LE(offset, 42);

    centralParts.push(centralHeader, nameBuf);
    offset += localHeader.length + nameBuf.length + dataBuf.length;
  }

  const centralDir = Buffer.concat(centralParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralDir.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localParts, centralDir, eocd]);
}

function createSampleDocxBuffer(heading: string, paragraph: string): Buffer {
  return createUncompressedZip([
    {
      name: '[Content_Types].xml',
      content: `<?xml version="1.0" encoding="UTF-8"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
</Types>`
    },
    {
      name: '_rels/.rels',
      content: `<?xml version="1.0" encoding="UTF-8"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`
    },
    {
      name: 'word/document.xml',
      content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    <w:p>
      <w:pPr><w:pStyle w:val="Heading1"/></w:pPr>
      <w:r><w:t>${heading}</w:t></w:r>
    </w:p>
    <w:p>
      <w:r><w:t>${paragraph}</w:t></w:r>
    </w:p>
  </w:body>
</w:document>`
    }
  ]);
}

it('preserves role labels surrounding bold DOCX names and their source offsets', async () => {
  const paragraph = 'Sinh viên thực hiện: </w:t></w:r><w:r><w:rPr><w:b/></w:rPr><w:t>Lê Minh</w:t></w:r><w:r><w:t xml:space="preserve">. Người hướng dẫn: </w:t></w:r><w:r><w:rPr><w:b/></w:rPr><w:t>Trần An';
  const parsed = await new DocxDocumentLoader().parse(createSampleDocxBuffer('Trang bìa', paragraph), 'roles.docx');
  expect(parsed.normalizedText).toContain('Sinh viên thực hiện: Lê Minh. Người hướng dẫn: Trần An');
  for (const section of parsed.sections) {
    expect(parsed.normalizedText.slice(section.startOffset, section.endOffset)).toBe(section.content);
  }
});

it('preserves mixed inline HTML text without duplicating nested blocks or unsafe content', async () => {
  const parsed = await new HtmlDocumentLoader().parse(Buffer.from('<div>Thông tin luận văn<p>Người thực hiện: <strong>Lê <em>Minh</em></strong> (2025).</p><table><tr><td><p>Người hướng dẫn: <b>Trần An</b>.</p></td></tr></table><script>BAD_SCRIPT</script>Hết thông tin</div>'));
  expect(parsed.normalizedText).toBe('Thông tin luận văn\n\nNgười thực hiện: Lê Minh (2025).\n\nNgười hướng dẫn: Trần An.\n\nHết thông tin');
});

/** Builds a valid 2-page PDF 1.4 binary with exact xref byte offsets */
function createTwoPagePdfBuffer(page1Text: string, page2Text: string): Buffer {
  const s1 = `BT /F1 12 Tf 72 720 Td (${page1Text}) Tj ET`;
  const s2 = `BT /F1 12 Tf 72 720 Td (${page2Text}) Tj ET`;

  const objects = [
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
    '2 0 obj\n<< /Type /Pages /Kids [3 0 R 4 0 R] /Count 2 >>\nendobj\n',
    '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 5 0 R >> >> /Contents 6 0 R >>\nendobj\n',
    '4 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 5 0 R >> >> /Contents 7 0 R >>\nendobj\n',
    '5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n',
    `6 0 obj\n<< /Length ${Buffer.byteLength(s1, 'ascii')} >>\nstream\n${s1}\nendstream\nendobj\n`,
    `7 0 obj\n<< /Length ${Buffer.byteLength(s2, 'ascii')} >>\nstream\n${s2}\nendstream\nendobj\n`
  ];

  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [0];
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(pdf, 'ascii'));
    pdf += obj;
  }

  const xrefStart = Buffer.byteLength(pdf, 'ascii');
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += '0000000000 65535 f \n';
  for (let i = 1; i <= objects.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`;
  return Buffer.from(pdf, 'ascii');
}

class DeterministicTestEmbeddingProvider implements EmbeddingProvider {
  public readonly name = 'test-embed';
  public callCount = 0;

  public async embed(options: EmbeddingOptions): Promise<EmbeddingResult> {
    this.callCount++;
    const dims = options.model === 'nomic-embed-text' ? 4 : 3;
    const embeddings = options.texts.map((t) => {
      const base = Array.from({ length: dims }, (_, i) => ((t.length + i + 1) % 7) + 0.1);
      return base;
    });
    return {
      model: options.model,
      dimensions: dims,
      embeddings
    };
  }
}

describe('@zinh8803/knowledge', () => {
  let dbManager: SqliteDatabaseManager;
  let tempDir: string;
  let fileStorage: LocalFileStorage;

  beforeEach(async () => {
    dbManager = new SqliteDatabaseManager({ dbPath: ':memory:' });
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'lka-knowledge-test-'));
    fileStorage = new LocalFileStorage(tempDir);
  });

  afterEach(async () => {
    dbManager.close();
    await fs.rm(tempDir, { recursive: true, force: true });
  });

  it('extracts Markdown heading breadcrumbs while ignoring # inside code blocks', async () => {
    const loader = new MarkdownDocumentLoader();
    const md = [
      '# Yii2 Guide',
      '',
      'Giới thiệu tổng quan về Yii2 Framework.',
      '',
      '## Cấu hình Database',
      '',
      '```php',
      '# Đây là comment trong code block, không phải heading!',
      "$db = new Connection(['dsn' => 'sqlite:@app/data.db']);",
      '```',
      '',
      '### Tối ưu Schema Cache',
      '',
      'Bật enableSchemaCache trong môi trường production.'
    ].join('\n');

    const parsed = await loader.parse(Buffer.from(md, 'utf8'));
    expect(parsed.sections).toHaveLength(3);
    expect(parsed.sections[0]?.heading).toBe('Yii2 Guide');
    expect(parsed.sections[1]?.heading).toBe('Yii2 Guide > Cấu hình Database');
    expect(parsed.sections[1]?.content).toContain('# Đây là comment trong code block');
    expect(parsed.sections[2]?.heading).toBe(
      'Yii2 Guide > Cấu hình Database > Tối ưu Schema Cache'
    );
    expect(detectTextLanguage(parsed.normalizedText)).toBe('vi');
  });

  it('chunks long sections with overlap while respecting token limits', async () => {
    const loader = new MarkdownDocumentLoader();
    const chunker = new ChunkingEngine({ chunkSizeTokens: 80, chunkOverlapTokens: 20 });

    const paragraphs = Array.from(
      { length: 8 },
      (_, idx) =>
        `Đoạn số ${idx + 1}: Hệ thống lưu trữ và truy xuất kiến thức chạy cục bộ bằng SQLite FTS5 giúp trả lời chính xác mà không cần kết nối đám mây.`
    ).join('\n\n');

    const parsed = await loader.parse(Buffer.from(`# Kiến trúc\n\n${paragraphs}`, 'utf8'));
    const chunks = chunker.chunkDocument(parsed);

    expect(chunks.length).toBeGreaterThan(2);
    for (const chunk of chunks) {
      expect(chunk.tokenCount).toBeLessThanOrEqual(80);
      expect(chunk.heading).toBe('Kiến trúc');
    }
    expect(chunks[1]!.content).toContain('Đoạn số');
  });

  it('parses PDF (with page numbers), DOCX, HTML (stripping scripts), JSON, and CSV formats', async () => {
    // 1. PDF
    const pdfLoader = new PdfDocumentLoader();
    const pdfBuf = createTwoPagePdfBuffer('First page architecture overview', 'Second page security rules');
    const parsedPdf = await pdfLoader.parse(pdfBuf, 'spec.pdf');
    expect(parsedPdf.sections).toHaveLength(2);
    expect(parsedPdf.sections[0]?.pageNumber).toBe(1);
    expect(parsedPdf.sections[0]?.content).toContain('First page architecture overview');
    expect(parsedPdf.sections[1]?.pageNumber).toBe(2);
    expect(parsedPdf.sections[1]?.content).toContain('Second page security rules');

    // 2. DOCX
    const docxLoader = new DocxDocumentLoader();
    const docxBuf = createSampleDocxBuffer('Internal Policy', 'All local APIs bind to 127.0.0.1.');
    const parsedDocx = await docxLoader.parse(docxBuf, 'policy.docx');
    expect(parsedDocx.normalizedText).toContain('All local APIs bind to 127.0.0.1.');
    expect(parsedDocx.sections[0]?.heading).toBe('Internal Policy');

    // 3. HTML (must strip <script> and <style>)
    const htmlLoader = new HtmlDocumentLoader();
    const htmlBuf = Buffer.from(
      `<html><head><style>body{color:red}</style><script>alert("xss")</script></head>
       <body><h1>Deployment</h1><h2>Dockerless Mode</h2><p>Runs directly on Node.js.</p></body></html>`,
      'utf8'
    );
    const parsedHtml = await htmlLoader.parse(htmlBuf);
    expect(parsedHtml.normalizedText).not.toContain('alert');
    expect(parsedHtml.normalizedText).toContain('Runs directly on Node.js.');
    expect(parsedHtml.sections.some((s) => s.heading === 'Deployment > Dockerless Mode')).toBe(
      true
    );

    // 4. JSON
    const jsonLoader = new JsonDocumentLoader();
    const parsedJson = await jsonLoader.parse(
      Buffer.from(JSON.stringify({ server: { host: '127.0.0.1', port: 4317 } }), 'utf8'),
      'config.json'
    );
    expect(parsedJson.sections[0]?.heading).toBe('server');
    expect(parsedJson.normalizedText).toContain('4317');

    // 5. CSV
    const csvLoader = new CsvDocumentLoader();
    const parsedCsv = await csvLoader.parse(
      Buffer.from('code,description\nERR_01,Ollama offline\nERR_02,Model missing\n', 'utf8'),
      'errors.csv'
    );
    expect(parsedCsv.sections[0]?.heading).toBe('code, description');
    expect(parsedCsv.normalizedText).toContain('code: ERR_01 | description: Ollama offline');
  });

  it('preserves the indexed document when an incremental replacement fails', async () => {
    const provider = new DeterministicTestEmbeddingProvider();
    const service = new DocumentIngestionService({ repositories: dbManager.repositories, fileStorage, embeddingProvider: provider });
    const kb = dbManager.repositories.knowledgeBases.create({ name: 'Safe replacement', embeddingModel: 'bge-m3' });
    const original = await service.ingestBuffer({ knowledgeBaseId: kb.id, filename: 'guide.txt', content: Buffer.from('Original source remains available.') });
    vi.spyOn(provider, 'embed').mockRejectedValueOnce(new Error('Embedding failed'));
    await expect(service.ingestBuffer({ knowledgeBaseId: kb.id, filename: 'guide.txt', content: Buffer.from('Replacement source.'), incremental: true })).rejects.toThrow();
    expect(dbManager.repositories.documents.findById(original.document.id)?.status).toBe('Ready');
    expect(dbManager.repositories.chunks.listByDocument(kb.id, original.document.id).length).toBeGreaterThan(0);
    expect((await fileStorage.readDocumentFile(original.document.storagePath)).toString()).toContain('Original source');
  });

  it('supports vector indexing, incremental updates, model-switch vector rebuild, and BackgroundIndexingQueue', async () => {
    const embedProvider = new DeterministicTestEmbeddingProvider();
    const service = new DocumentIngestionService({
      repositories: dbManager.repositories,
      fileStorage,
      embeddingProvider: embedProvider
    });
    const queue = new BackgroundIndexingQueue({
      repositories: dbManager.repositories,
      ingestionService: service
    });

    const kb = dbManager.repositories.knowledgeBases.create({
      name: 'Vector KB',
      embeddingModel: 'bge-m3'
    });

    const v1Content = Buffer.from('# Hướng dẫn\n\nPhiên bản đầu tiên của tài liệu.', 'utf8');
    const first = await service.ingestBuffer({
      knowledgeBaseId: kb.id,
      filename: 'guide.md',
      content: v1Content
    });

    expect(first.document.status).toBe('Ready');
    expect(first.embeddedChunksCount).toBe(1);
    expect(dbManager.repositories.vectors.countByKnowledgeBase(kb.id, 'bge-m3')).toBe(1);

    // Non-incremental duplicate still throws DuplicateDocumentError
    await expect(
      service.ingestBuffer({
        knowledgeBaseId: kb.id,
        filename: 'guide-dup.md',
        content: v1Content
      })
    ).rejects.toThrow(DuplicateDocumentError);

    // Incremental import with identical content skips re-embedding!
    const callsBeforeSkip = embedProvider.callCount;
    const skipped = await service.ingestBuffer({
      knowledgeBaseId: kb.id,
      filename: 'guide.md',
      content: v1Content,
      incremental: true
    });
    expect(skipped.skippedUnchanged).toBe(true);
    expect(embedProvider.callCount).toBe(callsBeforeSkip);

    // Incremental import with modified content replaces old document & vectors cleanly
    const v2Content = Buffer.from('# Hướng dẫn\n\nPhiên bản thứ hai đã cập nhật nội dung.', 'utf8');
    const updated = await service.ingestBuffer({
      knowledgeBaseId: kb.id,
      filename: 'guide.md',
      content: v2Content,
      incremental: true
    });
    expect(updated.skippedUnchanged).toBeUndefined();
    expect(dbManager.repositories.documents.listByKnowledgeBase(kb.id)).toHaveLength(1);
    expect(dbManager.repositories.vectors.countByKnowledgeBase(kb.id, 'bge-m3')).toBe(1);

    // Switch embedding model via BackgroundIndexingQueue rebuild job (3d -> 4d nomic-embed-text)
    const rebuildJob = queue.enqueueRebuildVectors(kb.id, 'nomic-embed-text');
    await queue.drain();

    const finishedJob = dbManager.repositories.indexingJobs.findById(rebuildJob.id);
    expect(finishedJob?.status).toBe('Completed');
    expect(finishedJob?.progress).toBe(100);
    expect(dbManager.repositories.vectors.countByKnowledgeBase(kb.id, 'bge-m3')).toBe(0);
    expect(dbManager.repositories.vectors.countByKnowledgeBase(kb.id, 'nomic-embed-text')).toBe(1);
    expect(dbManager.repositories.knowledgeBases.findById(kb.id)?.embeddingDimensions).toBe(4);

    // Unsupported format still throws ValidationError
    await expect(
      service.ingestBuffer({
        knowledgeBaseId: kb.id,
        filename: 'malware.exe',
        content: Buffer.from('binary')
      })
    ).rejects.toThrow(ValidationError);
  });

  it('reports bounded embedding batch progress and never completes a failed import', async () => {
    const kb = dbManager.repositories.knowledgeBases.create({ name: 'Progress', embeddingModel: 'bge-m3' });
    const batchSizes: number[] = [];
    const service = new DocumentIngestionService({ repositories: dbManager.repositories, fileStorage,
      embeddingProvider: { name: 'test', async embed(options) {
        batchSizes.push(options.texts.length);
        return { model: options.model, dimensions: 2, embeddings: options.texts.map(() => [1, 0]) };
      } }
    });
    const progress: import('@zinh8803/shared').ImportProgress[] = [];
    const result = await service.ingestBuffer({ knowledgeBaseId: kb.id, filename: 'many.md', content: Buffer.from(Array.from({ length: 40 }, (_, index) => `# Section ${index}\n\nDistinct text for section ${index}.`).join('\n\n')),
      onProgress: value => { progress.push(value); }
    });
    expect(batchSizes.length).toBeGreaterThan(1);
    expect(Math.max(...batchSizes)).toBeLessThanOrEqual(16);
    expect(progress.map(value => value.percent)).toEqual(progress.map(value => value.percent).sort((a, b) => a - b));
    expect(progress.at(-1)).toEqual({ stage: 'complete', percent: 100 });
    expect(result.document.status).toBe('Ready');
    expect(result.embeddedChunksCount).toBe(result.chunks.length);
    const controller = new AbortController();
    const failed: number[] = [];
    await expect(service.ingestBuffer({ knowledgeBaseId: kb.id, filename: 'cancel.txt', content: Buffer.from('Cancelled document'), signal: controller.signal,
      onProgress: value => { failed.push(value.percent); controller.abort(); }
    })).rejects.toThrow();
    expect(failed).not.toContain(100);
  });
});
