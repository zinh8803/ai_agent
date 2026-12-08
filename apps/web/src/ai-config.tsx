import { useEffect, useRef, useState } from 'react';
import type { OllamaStatus, ResponseEffort } from '@zinh8803/shared';
import { RESPONSE_EFFORT_PRESETS } from '@zinh8803/shared/response-effort';
import { api, events } from './api';
import { Button } from './button';

type Translate = (en: string, vi: string) => string;

export function EffortSelect({ initial, t }: { initial: ResponseEffort; t: Translate }) {
  const [effort, setEffort] = useState(initial);
  const preset = effort === 'custom' ? null : RESPONSE_EFFORT_PRESETS[effort];
  return <section className="notice">
    <label className="field"><span>{t('Response effort', 'Mức xử lý AI')}</span>
      <select name="responseEffort" value={effort} onChange={event => setEffort(event.target.value as ResponseEffort)}>
        <option value="low">{t('Low — Fast, simple questions', 'Low — Nhanh, câu hỏi đơn giản')}</option>
        <option value="medium">{t('Medium — Balanced', 'Medium — Cân bằng')}</option>
        <option value="high">{t('High — More context', 'High — Nhiều ngữ cảnh')}</option>
        <option value="custom">{t('Custom — Keep advanced settings', 'Tùy chỉnh — Dùng thông số nâng cao')}</option>
      </select>
    </label>
    {preset && <p>{t(`Up to ${preset.topK} source excerpts • ${preset.contextLength} context tokens • ${preset.maxOutputTokens} output tokens.`, `Tối đa ${preset.topK} đoạn nguồn • Ngữ cảnh ${preset.contextLength} token • Đáp án tối đa ${preset.maxOutputTokens} token.`)}</p>}
    <p>{t('Low is useful for names and short facts. Medium suits summaries. High can use more sources but takes longer and is not guaranteed to be more accurate. These levels do not change the selected model.', 'Low phù hợp hỏi tên, thông tin ngắn. Medium phù hợp tóm tắt. High xem nhiều nguồn hơn nhưng chậm hơn, không đảm bảo chính xác hơn. Các mức này không đổi model đã chọn.')}</p>
    <p>{t('The AI receives selected excerpts, not every document. Loading a model for the first time can still take time. Custom uses the advanced context/output limits below.', 'AI chỉ nhận các đoạn được chọn, không đọc tất cả tài liệu mỗi lần hỏi. Lần đầu nạp model vẫn có thể chậm. Chọn Tùy chỉnh để dùng giới hạn ngữ cảnh/đầu ra bên dưới.')}</p>
  </section>;
}

export function AiSetupGuide({ t }: { t: Translate }) {
  return <details className="notice" open>
    <summary>{t('New here? Set up your AI in 4 steps', 'Mới bắt đầu? Cấu hình AI trong 4 bước')}</summary>
    <ol>
      <li>{t('Open Ollama on this computer. Refresh the model list; download a model if the list is empty.', 'Mở Ollama trên máy. Làm mới danh sách model; nếu chưa có, mở “Tải model” bên dưới ô chọn.')}</li>
      <li>{t('Choose a chat model and connect your knowledge base. Embedding models such as bge-m3 are for searching, not answering.', 'Chọn model chat và kho tài liệu. Model embedding như bge-m3 dùng để tìm kiếm, không dùng để trả lời.')}</li>
      <li>{t('For short questions choose Standard + Low. Use Medium for summaries. Lite quotes sources without a model; Agent checks evidence more conservatively and can be slower.', 'Hỏi nhanh: chọn Standard + Low. Tóm tắt: chọn Medium. Lite trích nguồn không dùng model; Agent kiểm tra bằng chứng chặt hơn và có thể chậm hơn.')}</li>
      <li>{t('Keep citations on, choose Vietnamese, save the agent, then ask a question in Chat. Agent changes apply to the next question.', 'Giữ bật trích dẫn nguồn, chọn tiếng Việt, lưu trợ lý rồi sang Chat đặt câu hỏi. Thay đổi trợ lý áp dụng từ câu hỏi kế tiếp.')}</li>
    </ol>
    <p>{t('Local models use your CPU/GPU/RAM, with no API fee. Downloads need internet and disk space. A larger model or more context can be slower.', 'Model local dùng CPU/GPU/RAM của máy, không có phí API. Tải model cần Internet và dung lượng ổ đĩa. Model lớn hoặc nhiều ngữ cảnh có thể chậm hơn.')}</p>
  </details>;
}

export function ModelSelect({ name, initial, label, t }: { name: string; initial: string; label: string; t: Translate }) {
  const [selected, setSelected] = useState(initial);
  const [status, setStatus] = useState<OllamaStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [model, setModel] = useState('');
  const [progress, setProgress] = useState('');
  const [pulling, setPulling] = useState(false);
  const controller = useRef<AbortController | null>(null);
  useEffect(() => {
    const request = new AbortController();
    void api<OllamaStatus>('/models/status', 'GET', undefined, request.signal)
      .then(setStatus).catch((err: unknown) => { if (!request.signal.aborted) setError(String(err)); })
      .finally(() => { if (!request.signal.aborted) setLoading(false); });
    return () => { request.abort(); controller.current?.abort(); };
  }, []);
  async function refresh() {
    setLoading(true); setError('');
    try { const next = await api<OllamaStatus>('/models/status'); setStatus(next); return next; }
    catch (err) { setError(err instanceof Error ? err.message : String(err)); return null; }
    finally { setLoading(false); }
  }
  async function pull() {
    const target = model.trim();
    if (!target || pulling) return;
    setPulling(true); setError(''); setProgress(t('Starting download…', 'Đang bắt đầu tải…'));
    const request = new AbortController(); controller.current = request;
    let completed = false;
    try {
      await events('/models/pull', { model: target, confirmed: true }, request.signal, (event, value) => {
        const data = value as { message?: string; status?: string; completed?: number; total?: number };
        if (event === 'error') throw new Error(data.message ?? 'Download failed');
        if (event === 'done') completed = true;
        else setProgress(`${data.status ?? t('Downloading', 'Đang tải')}${data.total ? ` ${Math.round((data.completed ?? 0) / data.total * 100)}%` : ''}`);
      });
      if (!completed) throw new Error(t('Download interrupted. Refresh the list or retry.', 'Tải bị gián đoạn. Làm mới danh sách hoặc thử lại.'));
      const next = await refresh();
      const installed = next?.models.find(item => item.name === target || item.name === `${target}:latest`);
      if (installed) setSelected(installed.name);
      setProgress(t('Downloaded. Select the model and save your configuration.', 'Đã tải. Chọn model và lưu cấu hình để sử dụng.'));
    } catch (err) {
      if (request.signal.aborted) setProgress(t('Download stopped.', 'Đã dừng tải.'));
      else setError(err instanceof Error ? err.message : String(err));
    } finally { setPulling(false); }
  }
  return <div className="stack">
    <label className="field"><span>{label}</span>
      <select name={name} value={selected} onChange={event => setSelected(event.target.value)} required>
        <option value="">{loading ? t('Loading models…', 'Đang tải danh sách…') : t('Select a model', 'Chọn model trên máy')}</option>
        {selected && !status?.models.some(item => item.name === selected) && <option value={selected}>{selected} — {t('not verified locally', 'chưa thấy trên máy')}</option>}
        {status?.models.map(item => <option key={item.name} value={item.name}>{item.name}</option>)}
      </select>
    </label>
    <Button type="button" variant="ghost" disabled={loading || pulling} onClick={() => void refresh()}>{t('Refresh models', 'Làm mới danh sách model')}</Button>
    {status && !status.available && <p role="status">{t('Cannot connect to Ollama. Open Ollama, then refresh.', 'Chưa kết nối Ollama. Mở Ollama rồi làm mới danh sách.')}</p>}
    {status?.available && status.models.length === 0 && <p>{t('No models installed. Download one below.', 'Máy chưa có model. Bạn có thể tải bên dưới.')}</p>}
    <details>
      <summary>{t('Missing a model? Download', 'Chưa có model? Tải model')}</summary>
      <label className="field"><span>{t('Ollama model name', 'Tên model Ollama')}</span><input value={model} onChange={event => setModel(event.target.value)} placeholder={name === 'embeddingModel' ? 'bge-m3' : 'qwen2.5:3b'} disabled={pulling} /></label>
      <p className="muted">{t('Enter an Ollama model name. Downloading may use several GB of data and disk space. Nothing downloads until you press the button.', 'Nhập tên model Ollama. Có thể tốn vài GB mạng và ổ đĩa. Chỉ tải khi bạn bấm nút bên dưới.')}</p>
      <Button type="button" variant="outline" disabled={!model.trim() || pulling || !status?.available} onClick={() => void pull()}>{t('Download this model', 'Tải model này')}</Button>
      {pulling && <Button type="button" variant="ghost" onClick={() => controller.current?.abort()}>{t('Stop download', 'Dừng tải')}</Button>}
      {progress && <p role="status">{progress}</p>}
    </details>
    {error && <p role="alert">{error}</p>}
  </div>;
}
