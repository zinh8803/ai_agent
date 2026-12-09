import path from 'node:path';
import { parse as parseCsvSync } from 'csv-parse/sync';
import mammoth from 'mammoth';
import { validateDocxBounds } from './docx-bounds.js';
import { type HTMLElement, NodeType, parse as parseHtml } from 'node-html-parser';
import { extractText } from 'unpdf';
import { type DocumentFormat, ValidationError } from '@zinh8803/shared';
import { normalizeDocumentText } from './normalizer.js';

export interface ParsedSection {
  heading: string | null;
  content: string;
  pageNumber: number | null;
  startOffset: number;
  endOffset: number;
}

export interface ParsedDocument {
  normalizedText: string;
  sections: ParsedSection[];
}

export interface DocumentLoader {
  supports(format: DocumentFormat): boolean;
  parse(content: Buffer, filename: string): Promise<ParsedDocument>;
}

const EXTENSION_TO_FORMAT: Record<string, DocumentFormat> = {
  '.txt': 'txt',
  '.md': 'md',
  '.markdown': 'md',
  '.pdf': 'pdf',
  '.docx': 'docx',
  '.json': 'json',
  '.csv': 'csv',
  '.html': 'html',
  '.htm': 'html'
};

export function detectDocumentFormat(filename: string): DocumentFormat {
  const ext = path.extname(filename).toLowerCase();
  const fmt = EXTENSION_TO_FORMAT[ext];
  if (!fmt) {
    throw new ValidationError(
      `Unsupported document format "${ext || 'unknown'}". Supported formats: .txt, .md, .pdf, .docx, .json, .csv, .html`,
      { filename, extension: ext }
    );
  }
  return fmt;
}

/** Alias preserved for backwards compatibility with Phase 1 callers */
export const detectSupportedPhase1Format = detectDocumentFormat;

export class TxtDocumentLoader implements DocumentLoader {
  public supports(format: DocumentFormat): boolean {
    return format === 'txt';
  }

  public async parse(content: Buffer): Promise<ParsedDocument> {
    const normalizedText = normalizeDocumentText(content.toString('utf8'));
    if (!normalizedText) {
      return { normalizedText: '', sections: [] };
    }
    return {
      normalizedText,
      sections: [
        {
          heading: null,
          pageNumber: null,
          content: normalizedText,
          startOffset: 0,
          endOffset: normalizedText.length
        }
      ]
    };
  }
}

export class MarkdownDocumentLoader implements DocumentLoader {
  public supports(format: DocumentFormat): boolean {
    return format === 'md';
  }

  public async parse(content: Buffer): Promise<ParsedDocument> {
    const normalizedText = normalizeDocumentText(content.toString('utf8'));
    if (!normalizedText) {
      return { normalizedText: '', sections: [] };
    }

    const lines = normalizedText.split('\n');
    const sections: ParsedSection[] = [];

    const headingStack: Array<{ level: number; title: string }> = [];
    let currentHeading: string | null = null;
    let currentLines: string[] = [];
    let sectionStartOffset = 0;
    let cursorOffset = 0;
    let inCodeFence = false;

    const flushSection = (endOffset: number): void => {
      const body = currentLines.join('\n').trim();
      if (body.length > 0) {
        sections.push({
          heading: currentHeading,
          content: body,
          pageNumber: null,
          startOffset: sectionStartOffset,
          endOffset
        });
      }
      currentLines = [];
    };

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i]!;
      const lineLengthWithBreak = line.length + (i < lines.length - 1 ? 1 : 0);

      if (/^```|^~~~/.test(line.trim())) {
        inCodeFence = !inCodeFence;
        currentLines.push(line);
        cursorOffset += lineLengthWithBreak;
        continue;
      }

      const headingMatch = !inCodeFence ? /^(#{1,6})\s+(.+?)\s*$/.exec(line) : null;
      if (headingMatch) {
        flushSection(cursorOffset);
        sectionStartOffset = cursorOffset;

        const level = headingMatch[1]!.length;
        const title = headingMatch[2]!.replace(/\s+#+\s*$/, '').trim();

        while (headingStack.length > 0 && headingStack[headingStack.length - 1]!.level >= level) {
          headingStack.pop();
        }
        headingStack.push({ level, title });
        currentHeading = headingStack.map((h) => h.title).join(' > ');
        currentLines.push(line);
      } else {
        currentLines.push(line);
      }

      cursorOffset += lineLengthWithBreak;
    }

    flushSection(normalizedText.length);

    return {
      normalizedText,
      sections
    };
  }
}

export class PdfDocumentLoader implements DocumentLoader {
  public supports(format: DocumentFormat): boolean {
    return format === 'pdf';
  }

  public async parse(content: Buffer, filename: string): Promise<ParsedDocument> {
    let pages: string[];
    try {
      const extracted = await extractText(new Uint8Array(content), { mergePages: false });
      pages = Array.isArray(extracted.text) ? extracted.text : [String(extracted.text ?? '')];
    } catch (err) {
      throw new ValidationError(
        `Failed to parse PDF document "${filename}": ${err instanceof Error ? err.message : String(err)}`
      );
    }

    const sections: ParsedSection[] = [];
    const normalizedPages: string[] = [];
    let cursor = 0;

    for (let i = 0; i < pages.length; i++) {
      const pageText = normalizeDocumentText(pages[i] ?? '');
      if (!pageText) {
        continue;
      }
      if (normalizedPages.length > 0) {
        cursor += 2; // '\n\n' separator between pages
      }
      const startOffset = cursor;
      const endOffset = cursor + pageText.length;
      cursor = endOffset;

      normalizedPages.push(pageText);
      sections.push({
        heading: null,
        content: pageText,
        pageNumber: i + 1,
        startOffset,
        endOffset
      });
    }

    const fullText = normalizedPages.join('\n\n');
    if (!fullText) {
      throw new ValidationError(
        `PDF "${filename}" contains no extractable text layer (scanned PDF OCR is not enabled in MVP).`
      );
    }

    return {
      normalizedText: fullText,
      sections
    };
  }
}

function extractSectionsFromHtmlTree(root: HTMLElement): ParsedDocument {
  // Remove dangerous or non-content tags completely
  root
    .querySelectorAll('script, style, noscript, template, svg, iframe')
    .forEach((el) => el.remove());

  const headingStack: Array<{ level: number; title: string }> = [];
  let currentHeading: string | null = null;
  let currentBlocks: string[] = [];
  const rawSections: Array<{ heading: string | null; text: string }> = [];

  const flush = (): void => {
    const joined = normalizeDocumentText(currentBlocks.join('\n\n'));
    if (joined) {
      rawSections.push({ heading: currentHeading, text: joined });
    }
    currentBlocks = [];
  };

  const BLOCK_TAGS = new Set([
    'P',
    'LI',
    'PRE',
    'BLOCKQUOTE',
    'TD',
    'TH',
    'ARTICLE',
    'SECTION',
    'MAIN',
    'DIV'
  ]);

  const walk = (node: HTMLElement): void => {
    const tag = node.tagName?.toUpperCase() ?? '';
    const headingMatch = /^H([1-6])$/.exec(tag);
    if (headingMatch) {
      flush();
      const level = Number.parseInt(headingMatch[1]!, 10);
      const title = normalizeDocumentText(node.textContent);
      if (title) {
        while (headingStack.length > 0 && headingStack[headingStack.length - 1]!.level >= level) {
          headingStack.pop();
        }
        headingStack.push({ level, title });
        currentHeading = headingStack.map((h) => h.title).join(' > ');
        currentBlocks.push(title);
      }
      return;
    }

    // Inline formatting must not discard the surrounding text. For example,
    // <p>Sinh viên thực hiện: <strong>Name</strong></p> is one complete fact.
    const hasBlockChildren = node.querySelector(
      'p, li, pre, blockquote, td, th, article, section, main, div, h1, h2, h3, h4, h5, h6'
    ) !== null;
    if (!hasBlockChildren && BLOCK_TAGS.has(tag)) {
      const txt = normalizeDocumentText(node.textContent);
      if (txt) {
        currentBlocks.push(txt);
      }
      return;
    }

    for (const child of node.childNodes) {
      if (child.nodeType === NodeType.ELEMENT_NODE) {
        walk(child as HTMLElement);
      } else if (child.nodeType === NodeType.TEXT_NODE) {
        const txt = normalizeDocumentText(child.rawText);
        if (txt) {
          currentBlocks.push(txt);
        }
      }
    }
  };

  walk(root);
  flush();

  if (rawSections.length === 0) {
    const fallback = normalizeDocumentText(root.textContent);
    if (!fallback) {
      return { normalizedText: '', sections: [] };
    }
    return {
      normalizedText: fallback,
      sections: [
        {
          heading: null,
          content: fallback,
          pageNumber: null,
          startOffset: 0,
          endOffset: fallback.length
        }
      ]
    };
  }

  const sections: ParsedSection[] = [];
  const parts: string[] = [];
  let cursor = 0;

  for (const rs of rawSections) {
    if (parts.length > 0) {
      cursor += 2;
    }
    const startOffset = cursor;
    const endOffset = cursor + rs.text.length;
    cursor = endOffset;
    parts.push(rs.text);
    sections.push({
      heading: rs.heading,
      content: rs.text,
      pageNumber: null,
      startOffset,
      endOffset
    });
  }

  return {
    normalizedText: parts.join('\n\n'),
    sections
  };
}

export class HtmlDocumentLoader implements DocumentLoader {
  public supports(format: DocumentFormat): boolean {
    return format === 'html';
  }

  public async parse(content: Buffer): Promise<ParsedDocument> {
    const htmlStr = content.toString('utf8');
    const root = parseHtml(htmlStr);
    const body = root.querySelector('body') ?? root;
    return extractSectionsFromHtmlTree(body);
  }
}

export class DocxDocumentLoader implements DocumentLoader {
  public supports(format: DocumentFormat): boolean {
    return format === 'docx';
  }

  public async parse(content: Buffer, filename: string): Promise<ParsedDocument> {
    try {
      await validateDocxBounds(content);
      const converted = await mammoth.convertToHtml({ buffer: content });
      const root = parseHtml(converted.value);
      return extractSectionsFromHtmlTree(root);
    } catch (err) {
      throw new ValidationError(
        `Failed to parse DOCX document "${filename}": ${err instanceof Error ? err.message : String(err)}`
      );
    }
  }
}

export class JsonDocumentLoader implements DocumentLoader {
  public supports(format: DocumentFormat): boolean {
    return format === 'json';
  }

  public async parse(content: Buffer, filename: string): Promise<ParsedDocument> {
    let parsedJson: unknown;
    try {
      parsedJson = JSON.parse(content.toString('utf8'));
    } catch (err) {
      throw new ValidationError(
        `Invalid JSON in "${filename}": ${err instanceof Error ? err.message : String(err)}`
      );
    }

    const rawSections: Array<{ heading: string | null; text: string }> = [];

    if (Array.isArray(parsedJson)) {
      parsedJson.forEach((item, idx) => {
        const formatted = normalizeDocumentText(JSON.stringify(item, null, 2));
        if (formatted) {
          rawSections.push({ heading: `Record ${idx + 1}`, text: formatted });
        }
      });
    } else if (parsedJson !== null && typeof parsedJson === 'object') {
      for (const [key, value] of Object.entries(parsedJson as Record<string, unknown>)) {
        const body =
          typeof value === 'string'
            ? normalizeDocumentText(value)
            : normalizeDocumentText(JSON.stringify(value, null, 2));
        if (body) {
          rawSections.push({ heading: key, text: `${key}:\n${body}` });
        }
      }
    } else {
      const primitiveText = normalizeDocumentText(String(parsedJson));
      if (primitiveText) {
        rawSections.push({ heading: null, text: primitiveText });
      }
    }

    const sections: ParsedSection[] = [];
    const parts: string[] = [];
    let cursor = 0;

    for (const rs of rawSections) {
      if (parts.length > 0) {
        cursor += 2;
      }
      const start = cursor;
      const end = cursor + rs.text.length;
      cursor = end;
      parts.push(rs.text);
      sections.push({
        heading: rs.heading,
        content: rs.text,
        pageNumber: null,
        startOffset: start,
        endOffset: end
      });
    }

    return {
      normalizedText: parts.join('\n\n'),
      sections
    };
  }
}

export class CsvDocumentLoader implements DocumentLoader {
  public supports(format: DocumentFormat): boolean {
    return format === 'csv';
  }

  public async parse(content: Buffer, filename: string): Promise<ParsedDocument> {
    let rows: string[][];
    try {
      rows = parseCsvSync(content.toString('utf8'), {
        skip_empty_lines: true,
        relax_column_count: true,
        trim: true
      }) as string[][];
    } catch (err) {
      throw new ValidationError(
        `Invalid CSV in "${filename}": ${err instanceof Error ? err.message : String(err)}`
      );
    }

    if (rows.length === 0) {
      return { normalizedText: '', sections: [] };
    }

    const headers = rows[0]!;
    const dataRows = rows.length > 1 ? rows.slice(1) : rows;
    const formattedRows: string[] = [];

    dataRows.forEach((row, idx) => {
      const pairs =
        rows.length > 1
          ? row.map((cell, colIdx) => `${headers[colIdx] ?? `col_${colIdx + 1}`}: ${cell}`)
          : row.map((cell, colIdx) => `col_${colIdx + 1}: ${cell}`);
      const line = normalizeDocumentText(`Row ${idx + 1} — ${pairs.join(' | ')}`);
      if (line) {
        formattedRows.push(line);
      }
    });

    const normalizedText = formattedRows.join('\n\n');
    if (!normalizedText) {
      return { normalizedText: '', sections: [] };
    }

    return {
      normalizedText,
      sections: [
        {
          heading: rows.length > 1 ? headers.join(', ') : null,
          content: normalizedText,
          pageNumber: null,
          startOffset: 0,
          endOffset: normalizedText.length
        }
      ]
    };
  }
}

export function createDefaultDocumentLoaders(): DocumentLoader[] {
  return [
    new TxtDocumentLoader(),
    new MarkdownDocumentLoader(),
    new PdfDocumentLoader(),
    new DocxDocumentLoader(),
    new JsonDocumentLoader(),
    new CsvDocumentLoader(),
    new HtmlDocumentLoader()
  ];
}
