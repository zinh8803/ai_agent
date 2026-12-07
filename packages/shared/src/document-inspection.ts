export interface DocumentSourceContext {
  documentId: string;
  documentName: string;
  documentVersion: number;
  chunkId: string;
  heading: string | null;
  pageNumber: number | null;
  before: string;
  content: string;
  after: string;
  startOffset: number | null;
  endOffset: number | null;
}

export type DocumentQualityIssue = 'not_ready' | 'empty_text' | 'short_text' | 'replacement_characters' | 'control_characters' | 'repeated_passages' | 'duplicate_document' | 'invalid_chunk_offsets';
export interface DocumentQualityReport {
  documentId: string;
  checkedAt: string;
  status: 'ok' | 'warning' | 'error';
  characterCount: number;
  chunkCount: number;
  issues: Array<{ code: DocumentQualityIssue; count: number }>;
  duplicates: Array<{ documentId: string; name: string }>;
}
