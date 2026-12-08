import React, { useCallback, useEffect, useRef, useState, lazy, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import {
  BookOpen,
  ImagePlus,
  Bot,
  MessageSquare,
  Activity,
  Settings,
  LayoutDashboard,
  Info,
  Plus,
  Upload,
  Send,
  Square,
  Sun,
  Moon,
  Menu,
  Search,
  X,
  Copy,
  RotateCcw,
  Trash2,
  Download,
  ShieldCheck
} from 'lucide-react';
import type {
  Agent,
  AgentRun,
  AgentRunStep,
  AnswerStyle,
  ImportProgress,
  AskResult,
  Citation,
  Conversation,
  Document as KnowledgeDocument,
  DocumentChunk,
  IndexingJob,
  InstalledDomainPack,
  KnowledgeBase,
  Message,
  OllamaStatus,
  RetrievalResult,
  ResponseEffort
} from '@zinh8803/shared';
import { api, download, answerStream, InterruptedAnswerError, importDocument } from './api';
import { Button } from './button';
import { AiSetupGuide, EffortSelect, ModelSelect } from './ai-config';
import './style.css';
import { PAGE_PATHS, pageFromPath, type Page } from './navigation';
import { QualityReport, SourceViewer } from './document-inspection';

const MarkdownContent = lazy(() => import('./markdown'));
const ImageStudio = lazy(() => import('./image-studio'));
type Lang = 'vi' | 'en';
type Translate = (en: string, vi: string) => string;
type Action = (work: () => Promise<void>) => void;
type StoredMessage = Message & { citations: Citation[]; interrupted?: boolean };
type InfoData = {
  agents: number;
  knowledgeBases: number;
  documents: number;
  memory: { rss: number };
  activeRuns: number;
  dataDir: string;
};
function useData<T>(
  url: string,
  version: number,
  fallback: T,
  onError: (message: string) => void,
  poll = 0
): T {
  const [result, setResult] = useState<{ url: string; data: T }>({ url, data: fallback });
  useEffect(() => {
    if (!url) return;
    let alive = true;
    const controller = new AbortController();
    const load = () => {
      void api<T>(url, 'GET', undefined, controller.signal)
        .then((value) => {
          if (alive) setResult({ url, data: value });
        })
        .catch((error: unknown) => {
          if (alive) onError(error instanceof Error ? error.message : 'Request failed');
        });
    };
    load();
    const timer = poll ? setInterval(load, poll) : undefined;
    return () => {
      alive = false;
      controller.abort();
      clearInterval(timer);
    };
  }, [url, version, onError, poll]);
  return result.url === url ? result.data : fallback;
}
function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
    </label>
  );
}
function Empty({ title, detail }: { title: string; detail: string }) {
  return (
    <div className="empty">
      <BookOpen size={30} />
      <h3>{title}</h3>
      <p>{detail}</p>
    </div>
  );
}
function Modal({
  title,
  close,
  children
}: {
  title: string;
  close: () => void;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  return (
    <dialog ref={ref} onCancel={close}>
      <div className="modal-head">
        <h2>{title}</h2>
        <Button variant="ghost" onClick={close} aria-label="Close">
          <X size={20} />
        </Button>
      </div>
      {children}
    </dialog>
  );
}
function Badge({ children }: { children: React.ReactNode }) {
  return <span className="badge">{children}</span>;
}
const nav = [
  ['dashboard', 'Overview', 'Tổng quan', LayoutDashboard],
  ['chat', 'Chat', 'Trò chuyện', MessageSquare],
  ['images', 'Create images', 'Tạo ảnh', ImagePlus],
  ['knowledge', 'Knowledge bases', 'Kho kiến thức', BookOpen],
  ['agents', 'Agents', 'Trợ lý', Bot],
  ['runs', 'Runtime', 'Lịch sử chạy', Activity],
  ['settings', 'Settings', 'Cài đặt', Settings],
  ['about', 'About', 'Giới thiệu', Info]
] as const;

function App() {
  const [page, updatePage] = useState<Page>(() => pageFromPath(window.location.pathname));
  const setPage = (next: Page) => {
    if (window.location.pathname !== PAGE_PATHS[next]) window.history.pushState(null, '', PAGE_PATHS[next]);
    updatePage(next);
  };
  useEffect(() => {
    const onPopState = () => { updatePage(pageFromPath(window.location.pathname)); setMenu(false); };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);
  const [language, setLanguage] = useState<Lang>(
    (localStorage.getItem('lka-language') as Lang) || 'vi'
  );
  const [theme, setTheme] = useState(localStorage.getItem('lka-theme') || 'dark');
  const [menu, setMenu] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(0);
  const [version, setVersion] = useState(0);
  const t: Translate = (en, vi) => (language === 'vi' ? vi : en);
  const refresh = () => setVersion((value) => value + 1);
  const onError = useCallback((message: string) => setError(message), []);
  const act: Action = (work) => {
    setBusy((n) => n + 1);
    setError('');
    void work()
      .catch((cause: unknown) => setError(cause instanceof Error ? cause.message : String(cause)))
      .finally(() => setBusy((n) => n - 1));
  };
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem('lka-theme', theme);
  }, [theme]);
  useEffect(() => {
    document.documentElement.lang = language;
    localStorage.setItem('lka-language', language);
  }, [language]);
  const kbs = useData<KnowledgeBase[]>('/knowledge-bases', version, [], onError);
  const agents = useData<Agent[]>('/agents', version, [], onError);
  const runs = useData<AgentRun[]>('/runs', version, [], onError);
  return (
    <div className="app-shell">
      <aside className={menu ? 'sidebar open' : 'sidebar'}>
        <a
          className="brand"
          href="/"
          onClick={(event) => {
            event.preventDefault();
            setPage('dashboard');
          }}
        >
          <span className="brand-icon">
            <BookOpen size={24} />
          </span>
          <span>
            LocalKnowledge<small>YOUR PRIVATE WORKSPACE</small>
          </span>
        </a>
        <div className="workspace-label">{t('WORKSPACE', 'KHÔNG GIAN LÀM VIỆC')}</div>
        <nav>
          {nav.map(([key, en, vi, Icon]) => (
            <a
              key={key}
              href={PAGE_PATHS[key]}
              aria-current={page === key ? 'page' : undefined}
              className={page === key ? 'nav-item selected' : 'nav-item'}
              onClick={(event) => {
                if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
                event.preventDefault();
                setPage(key);
                setMenu(false);
              }}
            >
              <Icon size={19} />
              {t(en, vi)}
              {key === 'knowledge' && <span className="nav-count">{kbs.length}</span>}
            </a>
          ))}
        </nav>
        <div className="privacy">
          <ShieldCheck size={21} />
          <div>
            {t('Local by design', 'Dữ liệu trên máy bạn')}
            <small>
              {t('No cloud. Your knowledge stays yours.', 'Không cloud. Bạn sở hữu tri thức.')}
            </small>
          </div>
        </div>
      </aside>
      <div className="workspace">
        <header className="topbar">
          <Button
            variant="ghost"
            className="menu-toggle"
            onClick={() => setMenu(!menu)}
            aria-label="Menu"
          >
            <Menu />
          </Button>
          <span className="breadcrumb">
            Workspace <span>/</span>{' '}
            {t(nav.find(([key]) => key === page)![1], nav.find(([key]) => key === page)![2])}
          </span>
          <div className="toolbar">
            <Badge>LOCAL</Badge>
            <button
              className="language"
              onClick={() => setLanguage(language === 'vi' ? 'en' : 'vi')}
            >
              {language.toUpperCase()}
            </button>
            <Button
              variant="ghost"
              onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
              aria-label={t('Change theme', 'Đổi giao diện')}
            >
              {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
            </Button>
          </div>
        </header>
        <main>
          {error && (
            <div className="error" role="alert">
              {error}
              <Button variant="ghost" onClick={() => setError('')} aria-label="Dismiss">
                <X size={16} />
              </Button>
            </div>
          )}
          {busy > 0 && (
            <div className="loading-line" role="status" aria-label={t('Working', 'Đang xử lý')} />
          )}
          {page === 'dashboard' && (
            <Dashboard {...{ t, version, onError, kbs, agents, runs }} navigate={setPage} />
          )}
          {page === 'knowledge' && <Knowledge {...{ t, version, onError, kbs, act, refresh }} />}
          {page === 'agents' && <Agents {...{ t, agents, kbs, act, refresh }} />}
          {page === 'chat' && <Chat {...{ t, agents, version, onError, act, refresh }} />}
          {page === 'images' && <Suspense fallback={<p role="status">{t('Loading image studio…', 'Đang mở công cụ tạo ảnh…')}</p>}><ImageStudio t={t} /></Suspense>}
          {page === 'runs' && <Runs {...{ t, version, onError, act, refresh }} />}
          {page === 'settings' && <Preferences {...{ t, version, onError, act, refresh }} />}
          {page === 'about' && (
            <>
              <div className="page-heading">
                <div>
                  <div className="eyebrow">LOCALKNOWLEDGE / 0.1.0</div>
                  <h1>{t('Knowledge, on your terms.', 'Tri thức trong tầm tay bạn.')}</h1>
                  <p>
                    {t(
                      'A private workspace for your documents and local AI.',
                      'Không gian riêng cho tài liệu và AI trên máy của bạn.'
                    )}
                  </p>
                </div>
              </div>
              <section className="panel about">
                <BookOpen size={48} />
                <h2>LocalKnowledge Agent</h2>
                <p>
                  {t(
                    'Built with TypeScript, SQLite and Ollama. Free and open source under the MIT license.',
                    'Xây dựng bằng TypeScript, SQLite và Ollama. Miễn phí và mã nguồn mở theo giấy phép MIT.'
                  )}
                </p>
                <p>
                  {t(
                    'Lite Mode works without a language model. Standard and Agent modes use your local Ollama installation.',
                    'Lite Mode không cần mô hình ngôn ngữ. Standard và Agent dùng Ollama cài trên máy.'
                  )}
                </p>
                <a href="/api/openapi.json" target="_blank" rel="noreferrer">
                  OpenAPI documentation
                </a>
                <p>
                  <a href={language === 'vi' ? '/docs/vi/' : '/docs/'} target="_blank" rel="noreferrer">
                    {t('Local documentation', 'Tài liệu local')}
                  </a>
                </p>
                <p className="muted">
                  {t(
                    'Local release by LocalKnowledge Agent contributors. Repository and donation links are not configured.',
                    'Bản phát hành local của cộng đồng LocalKnowledge Agent. Chưa cấu hình liên kết repository và tài trợ.'
                  )}
                </p>
              </section>
            </>
          )}
        </main>
      </div>
    </div>
  );
}

function Dashboard({
  t,
  version,
  onError,
  kbs,
  agents,
  runs,
  navigate
}: {
  t: Translate;
  version: number;
  onError: (s: string) => void;
  kbs: KnowledgeBase[];
  agents: Agent[];
  runs: AgentRun[];
  navigate: (p: Page) => void;
}) {
  const info = useData<InfoData | null>('/system/info', version, null, onError, 5000);
  const status = useData<OllamaStatus | null>('/models/status', version, null, onError);
  return (
    <>
      <div className="page-heading">
        <div>
          <div className="eyebrow">
            {t('YOUR KNOWLEDGE, CONNECTED', 'KẾT NỐI TRI THỨC CỦA BẠN')}
          </div>
          <h1>{t('Your local workspace', 'Không gian tri thức của bạn')}</h1>
          <p>
            {t(
              'Turn your documents into answers you can trust.',
              'Biến tài liệu thành câu trả lời có nguồn xác thực.'
            )}
          </p>
        </div>
        <Button onClick={() => navigate('chat')}>
          <MessageSquare size={18} />
          {t('Start a conversation', 'Bắt đầu trò chuyện')}
        </Button>
      </div>
      <div className="metrics">
        {[
          [BookOpen, t('Knowledge bases', 'Kho kiến thức'), kbs.length],
          [Bot, t('Agents', 'Trợ lý'), agents.length],
          [Activity, t('Documents', 'Tài liệu'), info?.documents ?? '—'],
          [
            ShieldCheck,
            t('Memory usage', 'Bộ nhớ sử dụng'),
            info ? `${Math.round(info.memory.rss / 1048576)} MB` : '—'
          ]
        ].map(([Icon, label, value], index) => {
          const Glyph = Icon as typeof BookOpen;
          return (
            <div className="metric" key={index}>
              <div>
                <span>{String(label)}</span>
                <Glyph size={20} />
              </div>
              <strong>{String(value)}</strong>
            </div>
          );
        })}
      </div>
      <div className="dashboard-grid">
        <section className="panel">
          <div className="section-heading">
            <h2>{t('Knowledge library', 'Thư viện tri thức')}</h2>
            <Button variant="ghost" onClick={() => navigate('knowledge')}>
              {t('Manage library', 'Quản lý thư viện')}
            </Button>
          </div>
          {kbs.length ? (
            kbs.slice(0, 5).map((kb) => (
              <button className="library-row" key={kb.id} onClick={() => navigate('knowledge')}>
                <span className="file-icon">
                  <BookOpen size={20} />
                </span>
                <div>
                  <strong>{kb.name}</strong>
                  <small>{kb.description || kb.domain}</small>
                </div>
                <Badge>{kb.language.toUpperCase()}</Badge>
              </button>
            ))
          ) : (
            <Empty
              title={t('A place for what you know', 'Nơi lưu giữ điều bạn biết')}
              detail={t(
                'Create your first knowledge base, then add documents.',
                'Tạo kho kiến thức đầu tiên, sau đó thêm tài liệu.'
              )}
            />
          )}
          <Button variant="outline" onClick={() => navigate('knowledge')}>
            <Plus size={17} />
            {t('Create knowledge base', 'Tạo kho kiến thức')}
          </Button>
        </section>
        <section className="panel model-panel">
          <div className="section-heading">
            <h2>{t('Local intelligence', 'AI trên máy')}</h2>
            <Bot size={24} />
          </div>
          <Badge>
            {status?.available
              ? t('Ollama connected', 'Ollama đã kết nối')
              : t('Ollama offline', 'Ollama chưa kết nối')}
          </Badge>
          <h3>{status?.models[0]?.name ?? 'Lite Mode'}</h3>
          <p>
            {status?.available
              ? t(
                  'Your models are ready. All processing stays on your machine.',
                  'Mô hình đã sẵn sàng. Dữ liệu được xử lý trên máy của bạn.'
                )
              : t(
                  'Search your documents without a model, or connect Ollama in Settings.',
                  'Tìm tài liệu không cần mô hình, hoặc kết nối Ollama trong Cài đặt.'
                )}
          </p>
          <p className="muted">{status?.guidance}</p>
          <Button variant="outline" onClick={() => navigate('settings')}>
            {t('Model settings', 'Cài đặt mô hình')}
          </Button>
        </section>
      </div>
      <section className="panel">
        <div className="section-heading">
          <h2>{t('Recent activity', 'Hoạt động gần đây')}</h2>
          <Button variant="ghost" onClick={() => navigate('runs')}>
            {t('View runtime', 'Xem lịch sử chạy')}
          </Button>
        </div>
        {runs.length ? (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>{t('Question', 'Câu hỏi')}</th>
                  <th>{t('Mode', 'Chế độ')}</th>
                  <th>{t('Status', 'Trạng thái')}</th>
                  <th>{t('Duration', 'Thời gian')}</th>
                </tr>
              </thead>
              <tbody>
                {runs.slice(0, 5).map((run) => (
                  <tr key={run.id}>
                    <td>{run.question}</td>
                    <td>{run.mode}</td>
                    <td>
                      <Badge>{run.status}</Badge>
                    </td>
                    <td>{run.durationMs ?? '—'} ms</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="muted">
            {t(
              'Your conversations and retrieval runs will appear here.',
              'Các cuộc trò chuyện và lần truy xuất sẽ xuất hiện tại đây.'
            )}
          </p>
        )}
      </section>
    </>
  );
}

function Knowledge({
  t,
  version,
  onError,
  kbs,
  act,
  refresh
}: {
  t: Translate;
  version: number;
  onError: (s: string) => void;
  kbs: KnowledgeBase[];
  act: Action;
  refresh: () => void;
}) {
  const [selected, setSelected] = useState('');
  const kbId = kbs.some((kb) => kb.id === selected) ? selected : (kbs[0]?.id ?? '');
  const [editor, setEditor] = useState<KnowledgeBase | 'new' | null>(null);
  const [preview, setPreview] = useState<{
    doc: KnowledgeDocument;
    chunks: DocumentChunk[];
  } | null>(null);
  const [query, setQuery] = useState('');
  const [mode, setMode] = useState('keyword');
  const [searchResult, setSearchResult] = useState<{ knowledgeBaseId: string; value: RetrievalResult } | null>(null);
  const result = searchResult?.knowledgeBaseId === kbId ? searchResult.value : null;
  const [uploading, setUploading] = useState(false);
  const uploadLock = useRef(false);
  const [importState, setImportState] = useState<{ filename: string; index: number; total: number; progress: ImportProgress | null; successes: number; errors: string[] } | null>(null);
  const docs = useData<KnowledgeDocument[]>(
    kbId ? `/knowledge-bases/${kbId}/documents` : '',
    version,
    [],
    onError,
    kbId ? 4000 : 0
  );
  const jobs = useData<IndexingJob[]>(
    kbId ? `/knowledge-bases/${kbId}/jobs` : '',
    version,
    [],
    onError,
    kbId ? 3000 : 0
  );
  const current = kbs.find((kb) => kb.id === kbId);
  const upload = (files: FileList | null) => {
    if (!files?.length || !kbId || uploadLock.current) return;
    const list = Array.from(files);
    uploadLock.current = true;
    setUploading(true);
    act(async () => {
      let successes = 0;
      const errors: string[] = [];
      try {
        for (const [index, file] of list.entries()) {
          setImportState({ filename: file.name, index, total: list.length, progress: null, successes, errors: [...errors] });
          try {
            await importDocument(`/knowledge-bases/${kbId}/documents/import-stream`, file, progress => {
              setImportState({ filename: file.name, index, total: list.length, progress, successes, errors: [...errors] });
            });
            successes++;
          } catch (error) {
            errors.push(`${file.name}: ${error instanceof Error ? error.message : String(error)}`);
          }
          setImportState({ filename: file.name, index: index + 1, total: list.length, progress: null, successes, errors: [...errors] });
          refresh();
        }
      } finally {
        uploadLock.current = false;
        setUploading(false);
        refresh();
      }
    });
  };
  return (
    <>
      <div className="page-heading">
        <div>
          <div className="eyebrow">{t('YOUR SOURCE OF TRUTH', 'NGUỒN TRI THỨC CỦA BẠN')}</div>
          <h1>{t('Knowledge bases', 'Kho kiến thức')}</h1>
          <p>
            {t(
              'Organize documents into focused, isolated collections.',
              'Tổ chức tài liệu thành các bộ sưu tập riêng biệt.'
            )}
          </p>
        </div>
        <Button onClick={() => setEditor('new')}>
          <Plus size={18} />
          {t('New knowledge base', 'Tạo kho kiến thức')}
        </Button>
      </div>
      <div className="kb-tabs">
        {kbs.map((kb) => (
          <button
            className={kb.id === kbId ? 'kb-tab active' : 'kb-tab'}
            key={kb.id}
            onClick={() => {
              setSelected(kb.id);
              setSearchResult(null);
            }}
          >
            <BookOpen size={18} />
            {kb.name}
          </button>
        ))}
      </div>
      {current ? (
        <>
          <section className="panel">
            <div className="section-heading">
              <div>
                <h2>{current.name}</h2>
                <p className="muted">{current.description || current.domain}</p>
              </div>
              <div className="toolbar">
                <Button variant="ghost" onClick={() => setEditor(current)}>
                  {t('Edit', 'Sửa')}
                </Button>
                <Button
                  variant="destructive"
                  onClick={() => {
                    if (
                      confirm(
                        t(
                          'Delete this knowledge base and all its documents?',
                          'Xóa kho kiến thức và toàn bộ tài liệu?'
                        )
                      )
                    )
                      act(async () => {
                        await api(`/knowledge-bases/${kbId}`, 'DELETE');
                        refresh();
                      });
                  }}
                >
                  <Trash2 size={16} />
                </Button>
              </div>
            </div>
            <label
              className={`dropzone ${uploading ? 'disabled' : ''}`}
              onDragOver={(event) => event.preventDefault()}
              onDrop={(event) => {
                event.preventDefault();
                if (!uploading) upload(event.dataTransfer.files);
              }}
            >
              <Upload size={28} />
              <strong>
                {uploading
                  ? t('Importing and indexing…', 'Đang nhập và lập chỉ mục…')
                  : t('Drop documents here, or browse', 'Kéo tài liệu vào đây hoặc chọn tệp')}
              </strong>
              <span>TXT · Markdown · PDF · DOCX · JSON · CSV · HTML · 50 MB</span>
              <input
                type="file"
                multiple
                disabled={uploading}
                accept=".txt,.md,.pdf,.docx,.json,.csv,.html"
                onChange={(event) => {
                  upload(event.target.files);
                  event.target.value = '';
                }}
              />
            </label>
            {importState && <section className="notice" aria-live="polite">
              <strong>{uploading ? `${importState.filename} · ${Math.min(importState.index + 1, importState.total)}/${importState.total}` : t('Import finished', 'Đã xử lý xong lượt nhập')}</strong>
              <p>{uploading ? (importState.progress ? t(
                `Processing: ${importState.progress.stage} — ${importState.progress.percent}%`,
                `${({ parsing: 'Đọc văn bản', chunking: 'Chia đoạn', embedding: 'Tạo vector', indexing: 'Lưu chỉ mục', complete: 'Hoàn tất' })[importState.progress.stage]} — ${importState.progress.percent}%`
              ) : t('Uploading file…', 'Đang gửi file…')) : `${importState.successes}/${importState.total} ${t('files imported successfully', 'file nhập thành công')}`}</p>
              <progress max={100} value={Math.floor((importState.index + (importState.progress?.percent ?? 0) / 100) / importState.total * 100)} aria-label={t('Batch progress', 'Tiến độ lượt nhập')} />
              <small>{t('Estimated by processing stages; 100% per file only after indexing finishes.', 'Phần trăm ước tính theo công đoạn; mỗi file chỉ đạt 100% khi lưu chỉ mục xong.')}</small>
              {importState.progress?.totalChunks !== undefined && <p>{importState.progress.completedChunks}/{importState.progress.totalChunks} {t('passages embedded', 'đoạn đã tạo vector')}</p>}
              {importState.errors.length > 0 && <ul role="alert">{importState.errors.map((error, index) => <li key={index}>{error}</li>)}</ul>}
            </section>}
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>{t('Document', 'Tài liệu')}</th>
                    <th>{t('Status', 'Trạng thái')}</th>
                    <th>{t('Chunks', 'Đoạn')}</th>
                    <th>{t('Actions', 'Thao tác')}</th>
                  </tr>
                </thead>
                <tbody>
                  {docs.map((doc) => (
                    <tr key={doc.id}>
                      <td>
                        <strong>{doc.name}</strong>
                        <small>
                          {(doc.sizeBytes / 1024).toFixed(1)} KB · v{doc.version}
                        </small>
                      </td>
                      <td>
                        <Badge>{doc.status}</Badge>
                        {doc.errorMessage && (
                          <small className="error-text">{doc.errorMessage}</small>
                        )}
                      </td>
                      <td>{doc.chunkCount}</td>
                      <td>
                        <div className="toolbar">
                          <Button
                            variant="ghost"
                            onClick={() =>
                              act(async () =>
                                setPreview({
                                  doc,
                                  chunks: await api(
                                    `/documents/${doc.id}/chunks?knowledgeBaseId=${kbId}`
                                  )
                                })
                              )
                            }
                          >
                            {t('Preview & check', 'Xem & kiểm tra')}
                          </Button>
                          <Button
                            variant="ghost"
                            aria-label="Reindex"
                            onClick={() =>
                              act(async () => {
                                await api(
                                  `/documents/${doc.id}/reindex?knowledgeBaseId=${kbId}`,
                                  'POST',
                                  {}
                                );
                                refresh();
                              })
                            }
                          >
                            <RotateCcw size={16} />
                          </Button>
                          <Button
                            variant="ghost"
                            aria-label="Delete document"
                            onClick={() => {
                              if (confirm(t('Delete document?', 'Xóa tài liệu?')))
                                act(async () => {
                                  await api(
                                    `/documents/${doc.id}?knowledgeBaseId=${kbId}`,
                                    'DELETE'
                                  );
                                  refresh();
                                });
                            }}
                          >
                            <Trash2 size={16} />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {docs.length === 0 && (
              <p className="muted">
                {t(
                  'No documents yet. Add a file to get started.',
                  'Chưa có tài liệu. Thêm tệp để bắt đầu.'
                )}
              </p>
            )}
          </section>
          <div className="dashboard-grid">
            <section className="panel">
              <h2>{t('Search playground', 'Thử tìm kiếm')}</h2>
              <form
                onSubmit={(event) => {
                  event.preventDefault();
                  act(async () =>
                    setSearchResult({ knowledgeBaseId: kbId, value: await api(`/knowledge-bases/${kbId}/search`, 'POST', { query, mode }) })
                  );
                }}
              >
                <Field label={t('Search query', 'Nội dung tìm kiếm')}>
                  <input
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    required
                  />
                </Field>
                <div className="toolbar">
                  <select
                    aria-label="Search mode"
                    value={mode}
                    onChange={(event) => setMode(event.target.value)}
                  >
                    <option value="keyword">Keyword</option>
                    <option value="semantic">Semantic</option>
                    <option value="hybrid">Hybrid</option>
                  </select>
                  <Button>
                    <Search size={16} />
                    {t('Search', 'Tìm kiếm')}
                  </Button>
                </div>
              </form>
              {result && (
                <div className="search-results">
                  <small>
                    {result.chunks.length} {t('results', 'kết quả')} · {result.durationMs} ms
                  </small>
                  {result.chunks.map((item) => (
                    <article key={item.chunk.id}>
                      <strong>{item.documentName}</strong>
                      <p>{item.chunk.content}</p>
                      <small>
                        {item.score.toFixed(4)} · {item.source}
                      </small>
                    </article>
                  ))}
                </div>
              )}
            </section>
            <section className="panel">
              <div className="section-heading">
                <h2>{t('Indexing jobs', 'Tác vụ chỉ mục')}</h2>
                <Button
                  variant="outline"
                  onClick={() =>
                    act(async () => {
                      await api(`/knowledge-bases/${kbId}/rebuild-vectors`, 'POST', {});
                      refresh();
                    })
                  }
                >
                  {t('Rebuild vectors', 'Tạo lại vector')}
                </Button>
              </div>
              {jobs.length ? (
                jobs.map((job) => (
                  <div className="job" key={job.id}>
                    <div>
                      <strong>{job.jobType}</strong>
                      <Badge>{job.status}</Badge>
                    </div>
                    <progress max={100} value={job.progress} />
                    <small>{job.errorMessage ?? `${job.progress}%`}</small>
                  </div>
                ))
              ) : (
                <p className="muted">
                  {t(
                    'No background jobs. Imports are indexed as they upload.',
                    'Chưa có tác vụ nền. Tài liệu được lập chỉ mục khi tải lên.'
                  )}
                </p>
              )}
            </section>
          </div>
        </>
      ) : (
        <Empty
          title={t('Build your first library', 'Tạo thư viện đầu tiên')}
          detail={t(
            'Start with a name and a topic. You can add documents next.',
            'Bắt đầu với tên và chủ đề. Sau đó bạn có thể thêm tài liệu.'
          )}
        />
      )}
      <DomainPacks t={t} version={version} onError={onError} act={act} refresh={refresh} />
      {editor && (
        <Modal title={t('Knowledge base', 'Kho kiến thức')} close={() => setEditor(null)}>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              const form = new FormData(event.currentTarget);
              const body = {
                name: form.get('name'),
                description: form.get('description'),
                domain: form.get('domain'),
                language: form.get('language'),
                embeddingModel: form.get('embeddingModel') || null
              };
              act(async () => {
                await api(
                  editor === 'new' ? '/knowledge-bases' : `/knowledge-bases/${editor.id}`,
                  editor === 'new' ? 'POST' : 'PATCH',
                  body
                );
                setEditor(null);
                refresh();
              });
            }}
          >
            {[
              ['name', t('Name', 'Tên')],
              ['description', t('Description', 'Mô tả')],
              ['domain', t('Domain', 'Lĩnh vực')],
              ['embeddingModel', t('Embedding model (optional)', 'Mô hình embedding (tùy chọn)')]
            ].map(([key, label]) => (
              <Field label={label!} key={key}>
                <input
                  name={key}
                  required={key === 'name'}
                  defaultValue={
                    editor === 'new'
                      ? key === 'domain'
                        ? 'general'
                        : ''
                      : String(editor[key as keyof KnowledgeBase] ?? '')
                  }
                />
              </Field>
            ))}
            <Field label={t('Language', 'Ngôn ngữ')}>
              <select name="language" defaultValue={editor === 'new' ? 'auto' : editor.language}>
                <option>auto</option>
                <option>vi</option>
                <option>en</option>
              </select>
            </Field>
            <Button>{t('Save knowledge base', 'Lưu kho kiến thức')}</Button>
          </form>
        </Modal>
      )}
      {preview && (
        <Modal title={preview.doc.name} close={() => setPreview(null)}>
          <h3>{t('Document text', 'Nội dung tài liệu')}</h3>
          <QualityReport documentId={preview.doc.id} knowledgeBaseId={preview.doc.knowledgeBaseId} t={t} />
          <pre className="document-preview">{preview.doc.extractedText}</pre>
          <h3>{t('Indexed chunks', 'Các đoạn đã lập chỉ mục')}</h3>
          {preview.chunks.map((chunk) => (
            <article className="chunk" key={chunk.id}>
              <Badge>{chunk.heading ?? `#${chunk.chunkIndex + 1}`}</Badge>
              <small>
                {chunk.pageNumber ? `Page ${chunk.pageNumber} · ` : ''}
                {chunk.tokenCount} tokens
              </small>
              <p>{chunk.content}</p>
            </article>
          ))}
        </Modal>
      )}
    </>
  );
}

function DomainPacks({
  t,
  version,
  onError,
  act,
  refresh
}: {
  t: Translate;
  version: number;
  onError: (message: string) => void;
  act: Action;
  refresh: () => void;
}) {
  const packs = useData<{ items: InstalledDomainPack[] }>(
    '/domain-packs',
    version,
    { items: [] },
    onError
  );
  const [working, setWorking] = useState(false);
  return (
    <section className="panel" style={{ marginTop: 24 }}>
      <h2>Domain Packs</h2>
      <p className="muted">
        {t(
          'Install a local knowledge bundle with its own library and agent. Only import packs from authors you trust.',
          'Cài gói kiến thức local kèm kho tài liệu và trợ lý riêng. Chỉ nhập gói từ tác giả bạn tin tưởng.'
        )}
      </p>
      <Field label={t('Import a pack (.zip)', 'Nhập gói (.zip)')}>
        <input
          type="file"
          accept=".zip"
          disabled={working}
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = '';
            if (!file) return;
            act(async () => {
              setWorking(true);
              try {
                const form = new FormData();
                form.set('file', file);
                await api('/domain-packs/import', 'POST', form);
                refresh();
              } finally {
                setWorking(false);
              }
            });
          }}
        />
      </Field>
      {working && (
        <p role="status">
          {t('Validating and indexing pack…', 'Đang kiểm tra và lập chỉ mục gói…')}
        </p>
      )}
      {!packs.items.length && (
        <p className="muted">{t('No packs installed.', 'Chưa cài gói nào.')}</p>
      )}
      {packs.items.map((pack) => (
        <div className="model-row" key={pack.id}>
          <div>
            <strong>{pack.manifest.name}</strong>
            <p className="muted">
              v{pack.manifest.version} · {pack.manifest.author} · {pack.manifest.license}
            </p>
          </div>
          <div className="actions">
            <Button
              variant="ghost"
              onClick={() =>
                act(() => download(`/domain-packs/${pack.id}/export`, `${pack.manifest.id}.zip`))
              }
            >
              <Download size={14} />
              {t('Export original', 'Xuất gói gốc')}
            </Button>
            <Button
              variant="ghost"
              disabled={working || !pack.knowledgeBaseId}
              onClick={() =>
                act(async () => {
                  setWorking(true);
                  try {
                    await api(`/domain-packs/${pack.id}/rebuild`, 'POST', {});
                    refresh();
                  } finally {
                    setWorking(false);
                  }
                })
              }
            >
              {t('Rebuild', 'Lập lại chỉ mục')}
            </Button>
            <Button
              variant="ghost"
              disabled={working}
              onClick={() => {
                if (
                  confirm(
                    t(
                      'Remove this pack and its library, agents and conversation history?',
                      'Gỡ gói này cùng kho tài liệu, trợ lý và lịch sử hội thoại liên quan?'
                    )
                  )
                )
                  act(async () => {
                    await api(`/domain-packs/${pack.id}`, 'DELETE');
                    refresh();
                  });
              }}
            >
              <Trash2 size={14} />
              {t('Uninstall', 'Gỡ cài đặt')}
            </Button>
          </div>
        </div>
      ))}
    </section>
  );
}

function Agents({
  t,
  agents,
  kbs,
  act,
  refresh
}: {
  t: Translate;
  agents: Agent[];
  kbs: KnowledgeBase[];
  act: Action;
  refresh: () => void;
}) {
  const [editor, setEditor] = useState<Agent | 'new' | null>(null);
  const [defaults, setDefaults] = useState({ chatModel: '', contextLength: 8192 });
  return (
    <>
      <div className="page-heading">
        <div>
          <div className="eyebrow">{t('SPECIALISTS FOR YOUR KNOWLEDGE', 'TRỢ LÝ CHUYÊN BIỆT')}</div>
          <h1>{t('Your agents', 'Trợ lý của bạn')}</h1>
          <p>
            {t(
              'Give each agent a purpose, a library and clear boundaries.',
              'Mỗi trợ lý có nhiệm vụ, kho tài liệu và phạm vi rõ ràng.'
            )}
          </p>
        </div>
        <Button
          disabled={!kbs.length}
          onClick={() =>
            act(async () => {
              setDefaults(
                await api<{ chatModel: string; contextLength: number }>('/system/settings')
              );
              setEditor('new');
            })
          }
        >
          <Plus size={18} />
          {t('Create agent', 'Tạo trợ lý')}
        </Button>
      </div>
      <div className="agent-grid">
        {agents.map((agent) => (
          <section className="panel agent-card" key={agent.id}>
            <div className="section-heading">
              <span className="agent-icon">
                <Bot size={26} />
              </span>
              <Badge>{agent.mode}</Badge>
            </div>
            <h2>{agent.name}</h2>
            <p>{agent.description || agent.model}</p>
            <div className="agent-meta">
              <BookOpen size={15} />
              {kbs.find((kb) => kb.id === agent.knowledgeBaseId)?.name}
              <span>{agent.strictDomainMode ? 'Strict' : 'General'}</span>
            </div>
            <div className="toolbar">
              <Button variant="outline" onClick={() => setEditor(agent)}>
                {t('Configure', 'Cấu hình')}
              </Button>
              <Button
                variant="ghost"
                aria-label="Delete agent"
                onClick={() => {
                  if (
                    confirm(
                      t(
                        'Delete agent and conversation history?',
                        'Xóa trợ lý và lịch sử hội thoại?'
                      )
                    )
                  )
                    act(async () => {
                      await api(`/agents/${agent.id}`, 'DELETE');
                      refresh();
                    });
                }}
              >
                <Trash2 size={16} />
              </Button>
            </div>
          </section>
        ))}
      </div>
      {!agents.length && (
        <Empty
          title={t('Meet your first specialist', 'Tạo trợ lý đầu tiên')}
          detail={t(
            'Create a knowledge base, then connect an agent to it.',
            'Tạo kho kiến thức, sau đó kết nối một trợ lý.'
          )}
        />
      )}
      {editor && (
        <Modal title={t('Agent builder', 'Cấu hình trợ lý')} close={() => setEditor(null)}>
          <AiSetupGuide t={t} />
          <form
            onSubmit={(event) => {
              event.preventDefault();
              const form = new FormData(event.currentTarget);
              const body: Record<string, unknown> = {};
              for (const key of [
                'name',
                'description',
                'knowledgeBaseId',
                'model',
                'responseEffort',
                'mode',
                'language',
                'systemInstructions'
              ])
                body[key] = form.get(key);
              for (const key of [
                'temperature',
                'contextLength',
                'maxOutputTokens',
                'maxRetrievalAttempts'
              ])
                body[key] = Number(form.get(key));
              for (const key of [
                'strictDomainMode',
                'requireCitations',
                'allowGeneralKnowledge',
                'enableConversationMemory'
              ])
                body[key] = form.has(key);
              body.enabledTools = form.getAll('enabledTools');
              act(async () => {
                await api(
                  editor === 'new' ? '/agents' : `/agents/${editor.id}`,
                  editor === 'new' ? 'POST' : 'PATCH',
                  body
                );
                setEditor(null);
                refresh();
              });
            }}
          >
            <div className="form-grid">
              <Field label={t('Name', 'Tên')}>
                <input name="name" defaultValue={editor === 'new' ? '' : editor.name} required />
              </Field>
              <Field label={t('Knowledge base', 'Kho kiến thức')}>
                <select
                  name="knowledgeBaseId"
                  defaultValue={editor === 'new' ? kbs[0]?.id : editor.knowledgeBaseId}
                >
                  {kbs.map((kb) => (
                    <option value={kb.id} key={kb.id}>
                      {kb.name}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label={t('Description', 'Mô tả')}>
                <input
                  name="description"
                  defaultValue={editor === 'new' ? '' : editor.description}
                />
              </Field>
              <ModelSelect name="model" initial={editor === 'new' ? defaults.chatModel : editor.model} label={t('Chat model on this computer', 'Model chat trên máy')} t={t} />
              <Field label={t('Mode', 'Chế độ')}>
                <select name="mode" defaultValue={editor === 'new' ? 'standard' : editor.mode}>
                  <option value="lite">{t('Lite — Source excerpts, no model', 'Lite — Trích nguồn, không dùng model')}</option>
                  <option value="standard">{t('Standard — Chat with documents', 'Standard — Hỏi đáp tài liệu')}</option>
                  <option value="agent">{t('Agent — Conservative evidence checks', 'Agent — Kiểm chứng chặt hơn')}</option>
                </select>
              </Field>
              <Field label={t('Answer language (Auto inherits knowledge base)', 'Ngôn ngữ trả lời (Auto theo kho kiến thức)')}>
                <select name="language" defaultValue={editor === 'new' ? 'vi' : editor.language}>
                  <option>vi</option>
                  <option>en</option>
                  <option>auto</option>
                </select>
              </Field>
            </div>
            <EffortSelect initial={editor === 'new' ? 'low' : editor.responseEffort ?? 'custom'} t={t} />
            <Field label={t('System instructions', 'Chỉ dẫn hệ thống')}>
              <textarea
                name="systemInstructions"
                rows={4}
                defaultValue={
                  editor === 'new'
                    ? 'Chỉ trả lời dựa trên tài liệu và trích dẫn nguồn [1], [2].'
                    : editor.systemInstructions
                }
              />
            </Field>
            <details>
            <summary>{t('Advanced settings', 'Cấu hình nâng cao')}</summary>
            <p className="muted">{t('Context and output limits below apply only to Custom effort. Temperature controls variation, not intelligence. Retrieval attempts apply to Agent mode.', 'Ngữ cảnh và giới hạn đầu ra bên dưới chỉ áp dụng khi chọn Tùy chỉnh. Temperature chỉnh độ đa dạng, không phải trí thông minh. Số lần tìm lại chỉ dùng trong chế độ Agent.')}</p>
            <div className="form-grid">
              {[
                ['temperature', 'Temperature', 0.2, 0, 2, 0.1],
                ['contextLength', 'Context length', defaults.contextLength, 512, 131072, 1],
                ['maxOutputTokens', 'Max output tokens', 1024, 64, 16384, 1],
                ['maxRetrievalAttempts', 'Retrieval attempts', 3, 1, 3, 1]
              ].map(([key, label, value, min, max, step]) => (
                <Field label={String(label)} key={String(key)}>
                  <input
                    type="number"
                    name={String(key)}
                    min={Number(min)}
                    max={Number(max)}
                    step={Number(step)}
                    defaultValue={
                      editor === 'new' ? Number(value) : Number(editor[key as keyof Agent])
                    }
                    required
                  />
                </Field>
              ))}
            </div>
            </details>
            {[
              ['strictDomainMode', 'Strict domain mode', 'Giới hạn lĩnh vực'],
              ['requireCitations', 'Require citations', 'Bắt buộc nguồn trích dẫn'],
              ['allowGeneralKnowledge', 'Allow general knowledge', 'Cho phép kiến thức tổng quát'],
              ['enableConversationMemory', 'Conversation memory', 'Ghi nhớ hội thoại']
            ].map(([key, en, vi]) => (
              <label className="check" key={key}>
                <input
                  type="checkbox"
                  name={key}
                  defaultChecked={
                    editor === 'new'
                      ? key !== 'allowGeneralKnowledge'
                      : Boolean(editor[key as keyof Agent])
                  }
                />
                {t(en!, vi!)}
              </label>
            ))}
            <h3>{t('Read-only tools', 'Công cụ chỉ đọc')}</h3>
            {[
              'search_knowledge',
              'read_document',
              'get_document_section',
              'search_glossary',
              'get_document_metadata'
            ].map((name) => (
              <label className="check" key={name}>
                <input
                  type="checkbox"
                  name="enabledTools"
                  value={name}
                  defaultChecked={editor !== 'new' && editor.enabledTools.includes(name)}
                />
                {name}
              </label>
            ))}
            <Button>{t('Save agent', 'Lưu trợ lý')}</Button>
          </form>
        </Modal>
      )}
    </>
  );
}

function Chat({
  t,
  agents,
  version,
  onError,
  act,
  refresh
}: {
  t: Translate;
  agents: Agent[];
  version: number;
  onError: (s: string) => void;
  act: Action;
  refresh: () => void;
}) {
  const [agentId, setAgentId] = useState(agents[0]?.id ?? '');
  const [answerStyle, setAnswerStyle] = useState<AnswerStyle>('grounded');
  const [chatEffort, setChatEffort] = useState<ResponseEffort | ''>('');
  const [conversationId, setConversationId] = useState('');
  const [messages, setMessages] = useState<StoredMessage[]>([]);
  const [question, setQuestion] = useState('');
  const [draft, setDraft] = useState('');
  const [streaming, setStreaming] = useState(false);
  const [loadingConversation, setLoadingConversation] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [citation, setCitation] = useState<Citation | null>(null);
  const controller = useRef<AbortController | null>(null);
  const conversationRequest = useRef<AbortController | null>(null);
  const bottom = useRef<HTMLDivElement>(null);
  const conversations = useData<Conversation[]>(
    `/conversations${agentId ? `?agentId=${agentId}` : ''}`,
    version,
    [],
    onError
  );
  useEffect(() => {
    if (!agentId && agents[0]) setAgentId(agents[0].id);
  }, [agentId, agents]);
  useEffect(() => () => { controller.current?.abort(); conversationRequest.current?.abort(); }, []);
  useEffect(() => {
    if (!streaming) return;
    const startedAt = Date.now();
    setElapsedSeconds(0);
    const timer = setInterval(() => setElapsedSeconds(Math.floor((Date.now() - startedAt) / 1000)), 1000);
    return () => clearInterval(timer);
  }, [streaming]);
  useEffect(() => {
    bottom.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [messages, draft]);
  const load = async (id: string) => {
    conversationRequest.current?.abort();
    const request = new AbortController();
    conversationRequest.current = request;
    setLoadingConversation(true);
    try {
      const loaded = await api<StoredMessage[]>(`/conversations/${id}/messages`, 'GET', undefined, request.signal);
      if (!request.signal.aborted) { setMessages(loaded); setConversationId(id); }
    } catch (error) {
      if (!request.signal.aborted) throw error;
    } finally {
      if (conversationRequest.current === request) { conversationRequest.current = null; setLoadingConversation(false); }
    }
  };
  const resetConversation = () => {
    conversationRequest.current?.abort();
    conversationRequest.current = null;
    setLoadingConversation(false);
    setConversationId('');
    setMessages([]);
  };
  const send = async () => {
    if (!question.trim() || !agentId || streaming || conversationRequest.current) return;
    const input = question;
    setQuestion('');
    setDraft('');
    setStreaming(true);
    controller.current = new AbortController();
    let activeConversationId = conversationId;
    setMessages((old) => [
      ...old,
      {
        id: crypto.randomUUID(),
        conversationId,
        role: 'user',
        content: input,
        runId: null,
        tokenCount: 0,
        createdAt: '',
        citations: []
      }
    ]);
    try {
      // Establish the conversation before generation so failures remain recoverable.
      if (!activeConversationId) {
        const conversation = await api<Conversation>('/conversations', 'POST', {
          agentId, title: input.slice(0, 80)
        }, controller.current.signal);
        activeConversationId = conversation.id;
        setConversationId(conversation.id);
      }
      const result = await answerStream(
        `/agents/${agentId}/stream`,
        { question: input, conversationId: activeConversationId, responseEffort: chatEffort || undefined, answerStyle },
        controller.current.signal,
        setDraft
      );
      setConversationId(result.conversationId);
      setMessages((old) => [...old, {
        id: result.messageId, conversationId: result.conversationId,
        role: 'assistant', content: result.answer, runId: result.runId,
        tokenCount: 0, createdAt: '', citations: result.citations
      }]);
    } catch (error) {
      if (error instanceof InterruptedAnswerError && error.partialAnswer) {
        setMessages((old) => [...old, {
          id: crypto.randomUUID(), conversationId: activeConversationId,
          role: 'assistant', content: error.partialAnswer, runId: null,
          tokenCount: 0, createdAt: '', citations: [], interrupted: true
        }]);
      }
      if (!controller.current.signal.aborted) throw error;
    } finally {
      setDraft('');
      setStreaming(false);
      refresh();
    }
  };
  return (
    <>
      <div className="page-heading compact">
        <div>
          <h1>{t('Ask your knowledge', 'Trò chuyện với tri thức')}</h1>
          <p>
            {t(
              'Answers grounded in your documents. Sources included.',
              'Câu trả lời dựa trên tài liệu, kèm nguồn tham khảo.'
            )}
          </p>
        </div>
        <select
          aria-label={t('Agent', 'Trợ lý')}
          value={agentId}
          disabled={streaming}
          onChange={(event) => {
            setAgentId(event.target.value);
            setChatEffort(''); setAnswerStyle('grounded');
            resetConversation();
          }}
        >
          <option value="" disabled>
            {t('Select agent', 'Chọn trợ lý')}
          </option>
          {agents.map((agent) => (
            <option value={agent.id} key={agent.id}>
              {agent.name} · {agent.mode}
            </option>
          ))}
        </select>
      </div>
      <div className="chat-layout">
        <aside className="conversation-list">
          <Button
            variant="outline"
            disabled={streaming}
            onClick={resetConversation}
          >
            <Plus size={16} />
            {t('New conversation', 'Hội thoại mới')}
          </Button>
          {conversations.map((conversation) => (
            <div
              className={
                conversation.id === conversationId ? 'conversation active' : 'conversation'
              }
              key={conversation.id}
            >
              <button disabled={streaming} onClick={() => act(() => load(conversation.id))}>
                {conversation.title}
              </button>
              <Button
                variant="ghost"
                disabled={streaming || loadingConversation}
                aria-label="Delete conversation"
                onClick={() => {
                  if (confirm(t('Delete conversation?', 'Xóa hội thoại?')))
                    act(async () => {
                      await api(`/conversations/${conversation.id}`, 'DELETE');
                      if (conversationId === conversation.id) {
                        setConversationId('');
                        setMessages([]);
                      }
                      refresh();
                    });
                }}
              >
                <Trash2 size={13} />
              </Button>
            </div>
          ))}
        </aside>
        <section className="chat-panel">
          <div className="messages">
            {!messages.length && (
              <div className="chat-welcome">
                <div className="welcome-icon">
                  <MessageSquare size={34} />
                </div>
                <h2>{t('What would you like to explore?', 'Bạn muốn tìm hiểu điều gì?')}</h2>
                <p>
                  {t(
                    'Choose an agent and ask a question about your documents.',
                    'Chọn trợ lý và đặt câu hỏi về tài liệu của bạn.'
                  )}
                </p>
                <div className="suggestions">
                  {[
                    t('Summarize the main ideas', 'Tóm tắt những ý chính'),
                    t('Find the relevant instructions', 'Tìm hướng dẫn liên quan')
                  ].map((text) => (
                    <button key={text} onClick={() => setQuestion(text)}>
                      {text}
                    </button>
                  ))}
                </div>
              </div>
            )}
            {messages.map((message) => (
              <article className={`message ${message.role}`} key={message.id}>
                <div className="message-avatar">
                  {message.role === 'assistant' ? <Bot size={18} /> : t('You', 'Bạn')}
                </div>
                <div className="message-content">
                  <div className="markdown">
                    <Suspense fallback={<p>{message.content}</p>}>
                      <MarkdownContent>{message.content}</MarkdownContent>
                    </Suspense>
                  </div>
                  {message.interrupted && (
                    <p role="status" className="muted">
                      {t(
                        'Interrupted answer — incomplete, unverified, and only kept in this view. Copy it before leaving or regenerate.',
                        'Câu trả lời bị ngắt — chưa hoàn tất, chưa kiểm chứng và chỉ giữ ở màn hình này. Sao chép trước khi rời trang hoặc chọn Tạo lại.'
                      )}
                    </p>
                  )}
                  {message.citations?.length > 0 && (
                    <div className="citations">
                      {message.citations.map((source) => (
                        <button key={source.id} onClick={() => setCitation(source)}>
                          <BookOpen size={13} />[{source.citationIndex}] {source.documentName}
                        </button>
                      ))}
                    </div>
                  )}
                  <Button
                    variant="ghost"
                    aria-label="Copy answer"
                    onClick={() => act(async () => navigator.clipboard.writeText(message.content))}
                  >
                    <Copy size={14} />
                  </Button>
                </div>
              </article>
            ))}
            {streaming && (
              <article className="message assistant">
                <div className="message-avatar">
                  <Bot size={18} />
                </div>
                <div className="message-content streaming">
                  {draft && <p className="muted">{t('Draft — sources not yet verified', 'Bản nháp — chưa kiểm chứng nguồn')}</p>}
                  {draft || t('Processing your request…', 'Đang xử lý yêu cầu…')}
                  <p role="status" className="muted">
                    {t('Elapsed', 'Đã chờ')}: {elapsedSeconds}s
                    {!draft && elapsedSeconds >= 30 && t(
                      ' — No answer tokens yet. The model may still be processing; you can stop this request.',
                      ' — Chưa có nội dung trả lời. Model có thể vẫn đang xử lý; bạn có thể nhấn Dừng.'
                    )}
                  </p>
                </div>
              </article>
            )}
            <div ref={bottom} />
          </div>
          {loadingConversation && <p role="status">{t('Loading conversation…', 'Đang tải hội thoại…')}</p>}
          {conversationId && !streaming && !loadingConversation && (
            <div className="conversation-tools">
              <Button
                variant="ghost"
                onClick={() =>
                  act(async () => {
                    setStreaming(true);
                    setDraft('');
                    const abort = new AbortController();
                    controller.current = abort;
                    try {
                      const result = await api<AskResult>(
                        `/conversations/${conversationId}/regenerate`,
                        'POST',
                        { responseEffort: chatEffort || undefined, answerStyle },
                        abort.signal
                      );
                      await load(result.conversationId);
                    } catch (error) {
                      if (!abort.signal.aborted) throw error;
                    } finally {
                      setStreaming(false);
                      refresh();
                    }
                  })
                }
              >
                <RotateCcw size={14} />
                {t('Regenerate', 'Tạo lại')}
              </Button>
              <Button
                variant="ghost"
                onClick={() =>
                  act(() =>
                    download(
                      `/conversations/${conversationId}/export?format=markdown`,
                      'conversation.md'
                    )
                  )
                }
              >
                <Download size={14} />
                {t('Export', 'Xuất')}
              </Button>
              <Button
                variant="ghost"
                onClick={() => {
                  const title = prompt(t('Conversation title', 'Tên hội thoại'));
                  if (title?.trim())
                    act(async () => {
                      await api(`/conversations/${conversationId}`, 'PATCH', { title });
                      refresh();
                    });
                }}
              >
                {t('Rename', 'Đổi tên')}
              </Button>
            </div>
          )}
          <form
            className="composer"
            onSubmit={(event) => {
              event.preventDefault();
              act(send);
            }}
          >
            <textarea
              aria-label={t('Question', 'Câu hỏi')}
              placeholder={t(
                'Ask a question about your knowledge…',
                'Đặt câu hỏi về kho kiến thức…'
              )}
              value={question}
              onChange={(event) => setQuestion(event.target.value)}
              disabled={!agentId || streaming || loadingConversation}
              rows={2}
              onKeyDown={(event) => {
                if (event.key === 'Enter' && !event.shiftKey) {
                  event.preventDefault();
                  act(send);
                }
              }}
            />
            {answerStyle === 'expanded' && <small className="muted">{t('Examples are AI-generated, not source quotes. Code is not executed. Medium is recommended for detailed examples. The answer appears after source checks.', 'Ví dụ do AI tạo, không phải trích nguyên văn. Code chưa được chạy. Nên chọn Medium cho ví dụ chi tiết; câu trả lời hiển thị sau khi kiểm tra nguồn.')}</small>}
            <div className="composer-toolbar">
              <label className="chat-effort">
                <span>{t('Answer style', 'Cách trả lời')}</span>
                <select aria-label={t('Answer style', 'Cách trả lời')} value={answerStyle} disabled={!agentId || streaming}
                  onChange={event => setAnswerStyle(event.target.value as AnswerStyle)}>
                  <option value="grounded">{t('Based on documents', 'Bám tài liệu')}</option>
                  <option value="expanded" disabled={agents.find(agent => agent.id === agentId)?.mode === 'lite'}>{t('Expanded explanation (Standard/Agent)', 'Giải thích mở rộng (Standard/Agent)')}</option>
                </select>
              </label>
              <label className="chat-effort">
                <span>{t('Effort', 'Mức xử lý')}</span>
                <select aria-label={t('Response effort for this chat', 'Mức xử lý trong chat')}
                  value={chatEffort} disabled={!agentId || streaming}
                  onChange={event => setChatEffort(event.target.value as ResponseEffort | '')}>
                  <option value="">{t('Agent default', 'Theo trợ lý')} ({agents.find(agent => agent.id === agentId)?.responseEffort ?? 'custom'})</option>
                  <option value="low">{t('Low · Fast', 'Low · Nhanh')}</option>
                  <option value="medium">{t('Medium · Balanced', 'Medium · Cân bằng')}</option>
                  <option value="high">{t('High · More context', 'High · Nhiều ngữ cảnh')}</option>
                </select>
              </label>
            {streaming ? (
              <Button
                type="button"
                variant="destructive"
                onClick={() => controller.current?.abort()}
              >
                <Square size={16} />
                {t('Stop', 'Dừng')}
              </Button>
            ) : (
              <Button disabled={!agentId || !question.trim() || loadingConversation} aria-label={t('Send', 'Gửi')}>
                <Send size={18} />
              </Button>
            )}
            </div>
          </form>
          <div className="chat-footnote">
            {t(
              'Local AI can make mistakes. Check the cited sources.',
              'AI có thể mắc lỗi. Hãy kiểm tra nguồn trích dẫn.'
            )}
          </div>
        </section>
      </div>
      {citation && (
        <Modal
          title={`[${citation.citationIndex}] ${citation.documentName}`}
          close={() => setCitation(null)}
        >
          <SourceViewer key={citation.chunkId} citation={citation} knowledgeBaseId={citation.knowledgeBaseId ?? ''} t={t} />
        </Modal>
      )}
    </>
  );
}

function Runs({
  t,
  version,
  onError,
  act,
  refresh
}: {
  t: Translate;
  version: number;
  onError: (message: string) => void;
  act: Action;
  refresh: () => void;
}) {
  const [detail, setDetail] = useState<{ run: AgentRun; steps: AgentRunStep[] } | null>(null);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const result = useData<{ items: AgentRun[]; total: number; page: number; pageSize: number } | null>(
    `/runs/page?page=${page}&pageSize=${pageSize}`, version, null, onError, 3000
  );
  const runs = result?.items ?? [];
  const currentPage = result?.page ?? page;
  const totalPages = Math.max(1, Math.ceil((result?.total ?? 0) / pageSize));
  return (
    <>
      <div className="page-heading">
        <div>
          <div className="eyebrow">{t('OBSERVABLE, NOT OPAQUE', 'MINH BẠCH TỪNG BƯỚC')}</div>
          <h1>{t('Runtime inspector', 'Lịch sử thực thi')}</h1>
          <p>
            {t(
              'Inspect retrieval, tool calls and execution results.',
              'Theo dõi truy xuất, công cụ và kết quả thực thi.'
            )}
          </p>
        </div>
        <Button variant="outline" onClick={refresh}>
          <RotateCcw size={16} />
          {t('Refresh', 'Làm mới')}
        </Button>
      </div>
      <nav className="toolbar" aria-label={t('Run history pagination', 'Phân trang lịch sử chạy')}>
        <label>{t('Rows per page', 'Số dòng mỗi trang')}{' '}
          <select value={pageSize} onChange={event => { setPageSize(Number(event.target.value)); setPage(1); }}>
            {[10, 20, 50].map(size => <option key={size} value={size}>{size}</option>)}
          </select>
        </label>
        <span role="status">{result ? `${t('Page', 'Trang')} ${currentPage}/${totalPages} · ${result.total} ${t('runs', 'lượt chạy')}` : t('Loading…', 'Đang tải…')}</span>
        <Button variant="outline" disabled={!result || currentPage <= 1} onClick={() => setPage(currentPage - 1)}>{t('Previous', 'Trước')}</Button>
        <Button variant="outline" disabled={!result || currentPage >= totalPages} onClick={() => setPage(currentPage + 1)}>{t('Next', 'Sau')}</Button>
      </nav>
      <section className="panel table-wrap">
        <table>
          <thead>
            <tr>
              <th>{t('Question', 'Câu hỏi')}</th>
              <th>{t('Status', 'Trạng thái')}</th>
              <th>{t('Mode', 'Chế độ')}</th>
              <th>Tokens</th>
              <th>{t('Duration', 'Thời gian')}</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {runs.map((run) => (
              <tr key={run.id}>
                <td>
                  <strong>{run.question}</strong>
                  <small>{new Date(run.createdAt).toLocaleString()}</small>
                </td>
                <td>
                  <Badge>{run.status}</Badge>
                </td>
                <td>{run.mode}</td>
                <td>
                  {run.promptTokens ?? '—'} / {run.completionTokens ?? '—'}
                </td>
                <td>{run.durationMs ?? '—'} ms</td>
                <td>
                  <div className="toolbar">
                    <Button
                      variant="ghost"
                      onClick={() =>
                        act(async () =>
                          setDetail({ run, steps: await api(`/runs/${run.id}/steps`) })
                        )
                      }
                    >
                      {t('Inspect', 'Chi tiết')}
                    </Button>
                    {!['Completed', 'Failed', 'Cancelled'].includes(run.status) && (
                      <Button
                        variant="destructive"
                        onClick={() =>
                          act(async () => {
                            await api(`/runs/${run.id}/cancel`, 'POST', {});
                            refresh();
                          })
                        }
                      >
                        {t('Cancel', 'Hủy')}
                      </Button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {result && !runs.length && (
          <Empty
            title={t('No executions yet', 'Chưa có lần thực thi')}
            detail={t(
              'Ask an agent a question to see its activity here.',
              'Đặt câu hỏi cho trợ lý để xem hoạt động tại đây.'
            )}
          />
        )}
      </section>
      {detail && (
        <Modal title={t('Execution details', 'Chi tiết thực thi')} close={() => setDetail(null)}>
          <small>{detail.run.id}</small>
          <h3>{detail.run.question}</h3>
          {detail.run.errorMessage && <p className="error-text">{detail.run.errorMessage}</p>}
          <p>
            {detail.run.retrievalAttempts} retrievals · {detail.run.toolCallCount} tools
          </p>
          {detail.steps.map((step) => (
            <article className="chunk" key={step.id}>
              <div className="section-heading">
                <Badge>{step.type}</Badge>
                <small>{step.durationMs} ms</small>
              </div>
              <pre>{JSON.stringify(step.payload, null, 2)}</pre>
            </article>
          ))}
        </Modal>
      )}
    </>
  );
}

type PreferencesData = {
  ollamaBaseUrl: string;
  chatModel: string;
  embeddingModel: string;
  contextLength: number;
  maxExecutionTimeMs: number;
  maxConcurrentRuns: number;
  theme: string;
  language: string;
};
function Preferences({
  t,
  version,
  onError,
  act,
  refresh
}: {
  t: Translate;
  version: number;
  onError: (s: string) => void;
  act: Action;
  refresh: () => void;
}) {
  const data = useData<PreferencesData | null>('/system/settings', version, null, onError);
  const info = useData<InfoData | null>('/system/info', version, null, onError);
  const status = useData<OllamaStatus | null>('/models/status', version, null, onError);
  const backups = useData<Array<{ id: string; createdAt: string; sizeBytes: number }>>(
    '/system/backups',
    version,
    [],
    onError
  );
  const [notice, setNotice] = useState('');
  return (
    <>
      <div className="page-heading">
        <div>
          <div className="eyebrow">{t('MAKE IT YOURS', 'TÙY CHỈNH KHÔNG GIAN')}</div>
          <h1>{t('Settings', 'Cài đặt')}</h1>
          <p>
            {t(
              'Local models, runtime limits and your preferences.',
              'Mô hình trên máy, giới hạn thực thi và tùy chọn của bạn.'
            )}
          </p>
        </div>
      </div>
      {notice && (
        <div className="notice" role="status">
          {notice}
        </div>
      )}
      <div className="dashboard-grid">
        <section className="panel">
          <h2>{t('Model & runtime', 'Mô hình & thực thi')}</h2>
          <AiSetupGuide t={t} />
          {data && (
            <form
              key={version}
              onSubmit={(event) => {
                event.preventDefault();
                const form = new FormData(event.currentTarget);
                const body = {
                  ...data,
                  ollamaBaseUrl: String(form.get('ollamaBaseUrl')),
                  chatModel: String(form.get('chatModel')),
                  embeddingModel: String(form.get('embeddingModel')),
                  contextLength: Number(form.get('contextLength')),
                  maxExecutionTimeMs: Number(form.get('maxExecutionTimeMs')),
                  maxConcurrentRuns: Number(form.get('maxConcurrentRuns'))
                };
                act(async () => {
                  await api('/system/settings', 'PATCH', body);
                  setNotice(
                    t(
                      'Saved. Restart the server to apply model connection and runtime changes.',
                      'Đã lưu. Khởi động lại server để áp dụng kết nối mô hình và giới hạn thực thi.'
                    )
                  );
                  refresh();
                });
              }}
            >
              {[
                ['ollamaBaseUrl', t('Ollama URL', 'Địa chỉ Ollama')]
              ].map(([key, label]) => (
                <Field key={key} label={label!}>
                  <input
                    name={key}
                    defaultValue={String(data[key as keyof PreferencesData])}
                    required
                    type={key === 'ollamaBaseUrl' ? 'url' : 'text'}
                  />
                </Field>
              ))}
              <ModelSelect name="chatModel" initial={data.chatModel} label={t('Default chat model', 'Model chat mặc định')} t={t} />
              <ModelSelect name="embeddingModel" initial={data.embeddingModel} label={t('Search embedding model', 'Model embedding để tìm kiếm')} t={t} />
              <p className="muted">{t('Defaults apply to new agents. Configure an existing agent under Your agents. Changing the embedding model requires rebuilding knowledge-base vectors.', 'Mặc định dùng cho trợ lý mới. Muốn đổi trợ lý đang dùng, mở Trợ lý → Cấu hình. Đổi model embedding cần tạo lại vector của kho kiến thức.')}</p>
              <div className="form-grid">
                {[
                  ['contextLength', 'Context length', 512, 131072],
                  ['maxExecutionTimeMs', 'Timeout (ms)', 1000, 600000],
                  ['maxConcurrentRuns', 'Concurrent runs', 1, 8]
                ].map(([key, label, min, max]) => (
                  <Field key={key} label={String(label)}>
                    <input
                      name={String(key)}
                      type="number"
                      min={Number(min)}
                      max={Number(max)}
                      defaultValue={Number(data[key as keyof PreferencesData])}
                      required
                    />
                  </Field>
                ))}
              </div>
              <Button>{t('Save settings', 'Lưu cài đặt')}</Button>
            </form>
          )}
        </section>
        <div className="stack">
          <section className="panel">
            <div className="section-heading">
              <h2>Ollama</h2>
              <Badge>
                {status?.available ? t('Connected', 'Đã kết nối') : t('Offline', 'Chưa kết nối')}
              </Badge>
            </div>
            {status?.guidance && <p>{status.guidance}</p>}
            {status?.models.map((item) => (
              <div className="model-row" key={item.name}>
                <Bot size={18} />
                <strong>{item.name}</strong>
                <Button
                  variant="ghost"
                  onClick={() =>
                    act(async () => {
                      const result = await api<{ available: boolean }>('/models/test', 'POST', {
                        model: item.name
                      });
                      setNotice(
                        result.available
                          ? t('Model is available.', 'Mô hình khả dụng.')
                          : t('Model is unavailable.', 'Không tìm thấy mô hình.')
                      );
                    })
                  }
                >
                  {t('Test', 'Kiểm tra')}
                </Button>
              </div>
            ))}

          </section>
          <section className="panel">
            <h2>{t('Storage & backup', 'Lưu trữ & sao lưu')}</h2>
            <p className="path">{info?.dataDir}</p>
            <p>
              {t(
                'Database snapshots include history and indexes. Keep the storage directory with original documents.',
                'Bản sao CSDL chứa lịch sử và chỉ mục. Giữ lại thư mục storage chứa tài liệu gốc.'
              )}
            </p>
            <Button
              variant="outline"
              onClick={() =>
                act(async () => {
                  await download('/system/backup', 'knowledge.sqlite', 'POST');
                  refresh();
                })
              }
            >
              <Download size={16} />
              {t('Download backup', 'Tải bản sao lưu')}
            </Button>
            <h3 style={{ marginTop: 24 }}>
              {t('Restore local snapshot', 'Khôi phục bản sao trên máy')}
            </h3>
            <p className="muted">
              {t(
                'Restore takes effect on server restart. The current database is backed up before replacement.',
                'Khôi phục khi server khởi động lại. CSDL hiện tại được sao lưu trước khi thay thế.'
              )}
            </p>
            {backups.map((backup) => (
              <div className="model-row" key={backup.id}>
                <small>
                  {new Date(backup.createdAt).toLocaleString()} ·{' '}
                  {Math.round(backup.sizeBytes / 1024)} KB
                </small>
                <Button
                  variant="ghost"
                  onClick={() => {
                    if (
                      confirm(
                        t(
                          'Restore this snapshot on next server restart? Newer data will be replaced.',
                          'Khôi phục bản sao này khi khởi động lại? Dữ liệu mới hơn sẽ bị thay thế.'
                        )
                      )
                    )
                      act(async () => {
                        await api('/system/restore', 'POST', {
                          backupId: backup.id,
                          confirmed: true
                        });
                        setNotice(
                          t(
                            'Restore scheduled. Restart the server to complete it.',
                            'Đã lên lịch khôi phục. Khởi động lại server để hoàn tất.'
                          )
                        );
                      });
                  }}
                >
                  {t('Restore', 'Khôi phục')}
                </Button>
              </div>
            ))}
          </section>
          <section className="panel">
            <h2>{t('LAN access', 'Truy cập LAN')}</h2>
            <Field label={t('Session bearer token', 'Bearer token cho phiên này')}>
              <input
                type="password"
                autoComplete="off"
                defaultValue={sessionStorage.getItem('lka-token') ?? ''}
                onBlur={(event) => {
                  sessionStorage.setItem('lka-token', event.target.value);
                  refresh();
                }}
              />
            </Field>
            <small>
              {t(
                'Only needed when the server is configured for authenticated LAN access.',
                'Chỉ cần khi server được cấu hình truy cập LAN có xác thực.'
              )}
            </small>
          </section>
        </div>
      </div>
    </>
  );
}

createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
