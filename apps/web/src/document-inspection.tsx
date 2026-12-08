import { useEffect, useRef, useState } from 'react';
import type { Citation, DocumentQualityIssue, DocumentQualityReport, DocumentSourceContext } from '@zinh8803/shared';
import { api } from './api';
import { Button } from './button';
type Translate = (en: string, vi: string) => string;

export function SourceViewer({ citation, knowledgeBaseId, t }: { citation: Citation; knowledgeBaseId: string; t: Translate }) {
  const [source, setSource] = useState<DocumentSourceContext | null>(null);
  const [error, setError] = useState('');
  const highlight = useRef<HTMLElement | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    setSource(null); setError('');
    void api<DocumentSourceContext>(`/documents/${encodeURIComponent(citation.documentId)}/source?knowledgeBaseId=${encodeURIComponent(knowledgeBaseId)}&chunkId=${encodeURIComponent(citation.chunkId)}`, 'GET', undefined, controller.signal)
      .then(value => { if (!controller.signal.aborted) setSource(value); }).catch((cause: unknown) => { if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : String(cause)); });
    return () => controller.abort();
  }, [citation.documentId, citation.chunkId, knowledgeBaseId]);
  useEffect(() => { highlight.current?.scrollIntoView({ block: 'center' }); }, [source]);
  if (error) return <div role="alert">
    <p>{t('Could not open the current source. The document may have been reindexed, moved or deleted. Ask again to obtain a fresh citation.', 'Không mở được nguồn hiện tại. Tài liệu có thể đã được lập lại chỉ mục, chuyển kho hoặc xóa. Hãy hỏi lại để nhận citation mới.')}</p>
    <p className="muted">{error}</p>
    <h3>{t('Saved excerpt from the previous answer', 'Trích đoạn đã lưu khi trả lời')}</h3><blockquote>{citation.excerpt}</blockquote>
  </div>;
  if (!source) return <p role="status">{t('Opening source…', 'Đang mở nguồn…')}</p>;
  return <>
    <p>{source.heading || t('No heading', 'Không có tiêu đề mục')}{source.pageNumber !== null ? ` · ${t('Page', 'Trang')} ${source.pageNumber}` : ''} · {t('Document version', 'Phiên bản tài liệu')} {source.documentVersion}</p>
    <p className="muted">{t('The highlighted passage was selected as a source. Surrounding text is shown for context. This is extracted text, not the original page layout.', 'Phần tô sáng là đoạn được chọn làm nguồn. Văn bản trước/sau giúp bạn đối chiếu ngữ cảnh. Đây là văn bản trích xuất, không phải bố cục trang gốc.')}</p>
    {source.startOffset === null && <p role="status">{t('Exact position is unavailable. Showing the indexed passage only.', 'Chưa xác định được vị trí chính xác. Chỉ hiển thị đoạn đã lập chỉ mục.')}</p>}
    <Button type="button" variant="outline" onClick={() => highlight.current?.scrollIntoView({ block: 'center', behavior: 'smooth' })}>{t('Go to highlighted passage', 'Đến đoạn tô sáng')}</Button>
    <div className="source-context" tabIndex={0} aria-label={t('Source passage and context', 'Đoạn nguồn và ngữ cảnh')}>
      <span>{source.before}</span><mark ref={highlight}>{source.content}</mark><span>{source.after}</span>
    </div>
  </>;
}

const issueText: Record<DocumentQualityIssue, [string, string]> = {
  not_ready: ['Document is not Ready; wait for indexing or inspect its error.', 'Tài liệu chưa Ready; đợi lập chỉ mục hoặc kiểm tra lỗi.'],
  empty_text: ['No extracted text. A scanned PDF may need OCR before importing.', 'Không có văn bản trích xuất. PDF scan có thể cần OCR trước khi nhập.'],
  short_text: ['Very little text was extracted. Check that all expected content is present.', 'Trích xuất được rất ít chữ. Kiểm tra xem có đủ nội dung mong đợi không.'],
  replacement_characters: ['Replacement characters found; check encoding or export the file again.', 'Có ký tự thay thế �; kiểm tra mã hóa hoặc xuất lại file.'],
  control_characters: ['Unexpected control characters found; check the extracted text.', 'Có ký tự điều khiển bất thường; kiểm tra văn bản trích xuất.'],
  repeated_passages: ['Long passages repeat at least three times; check headers or duplicated content.', 'Đoạn dài lặp ít nhất ba lần; kiểm tra tiêu đề lặp hoặc nội dung bị nhân bản.'],
  duplicate_document: ['Same normalized extracted content exists in this knowledge base.', 'Có tài liệu trong cùng kho với nội dung trích xuất giống nhau sau chuẩn hóa khoảng trắng.'],
  invalid_chunk_offsets: ['Some passage positions no longer match the extracted text; reindex the original file.', 'Vị trí một số đoạn không khớp văn bản trích xuất; lập lại chỉ mục từ file gốc.']
};

export function QualityReport({ documentId, knowledgeBaseId, t }: { documentId: string; knowledgeBaseId: string; t: Translate }) {
  const [report, setReport] = useState<DocumentQualityReport | null>(null);
  const [error, setError] = useState('');
  const [version, setVersion] = useState(0);
  useEffect(() => {
    const controller = new AbortController(); setReport(null); setError('');
    void api<DocumentQualityReport>(`/documents/${encodeURIComponent(documentId)}/quality?knowledgeBaseId=${encodeURIComponent(knowledgeBaseId)}`, 'GET', undefined, controller.signal)
      .then(value => { if (!controller.signal.aborted) setReport(value); }).catch((cause: unknown) => { if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : String(cause)); });
    return () => controller.abort();
  }, [documentId, knowledgeBaseId, version]);
  return <section className="notice">
    <h3>{t('Document quality check', 'Kiểm tra chất lượng tài liệu')}</h3>
    {error ? <p role="alert">{error}</p> : !report ? <p role="status">{t('Checking…', 'Đang kiểm tra…')}</p> : <>
      <p role="status">{report.status === 'ok' ? t('No warning signs found by these checks.', 'Chưa phát hiện dấu hiệu bất thường qua các kiểm tra này.') : t('Please review the warnings below.', 'Cần xem lại các cảnh báo bên dưới.')}</p>
      <p>{report.characterCount.toLocaleString()} {t('characters', 'ký tự')} · {report.chunkCount} {t('indexed passages', 'đoạn đã lập chỉ mục')}</p>
      <ul>{report.issues.map(issue => <li key={issue.code}>{t(...issueText[issue.code])} ({issue.count})</li>)}</ul>
      {report.duplicates.length > 0 && <p>{t('Matching documents', 'Tài liệu trùng nội dung')}: {report.duplicates.map(item => item.name).join(', ')}</p>}
    </>}
    <p className="muted">{t('Checks cover extracted text only. They cannot guarantee all pages were read or facts are correct. Nothing is changed or deleted.', 'Kiểm tra chỉ dựa trên văn bản trích xuất, không bảo đảm đọc đủ mọi trang hay nội dung đúng sự thật. Không tự sửa hoặc xóa tài liệu.')}</p>
    <Button type="button" variant="outline" onClick={() => setVersion(value => value + 1)}>{t('Check again', 'Kiểm tra lại')}</Button>
  </section>;
}
