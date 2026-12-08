import React, { useEffect, useState } from 'react';
import { ImagePlus, RefreshCw, Download, Trash2 } from 'lucide-react';
import type { GeneratedImage, ImageGenerationJob, ImageProviderStatus } from '@zinh8803/shared';
import { api, download, headers } from './api';
import { Button } from './button';

type Translate = (en: string, vi: string) => string;
type Status = ImageProviderStatus & { activeJob: ImageGenerationJob | null };

function ImagePreview({ image, t }: { image: GeneratedImage; t: Translate }) {
  const [src, setSrc] = useState('');
  const [error, setError] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    let objectUrl = '';
    setSrc('');
    setError('');
    void fetch(`/api/images/${image.id}/file`, {
      headers: headers(),
      redirect: 'error',
      cache: 'no-store',
      signal: controller.signal
    })
      .then(async (response) => {
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const blob = await response.blob();
        if (controller.signal.aborted) return;
        objectUrl = URL.createObjectURL(blob);
        setSrc(objectUrl);
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) setError(error instanceof Error ? error.message : 'Failed');
      });
    return () => {
      controller.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [image.id]);
  return (
    <figure className="generated-preview">
      {error ? (
        <p role="alert">
          {t('Cannot load this image.', 'Không tải được ảnh này.')} {error}
        </p>
      ) : src ? (
        <img
          src={src}
          width={image.settings.width}
          height={image.settings.height}
          alt={image.settings.prompt}
        />
      ) : (
        <p role="status">{t('Loading image…', 'Đang tải ảnh…')}</p>
      )}
      <figcaption>
        {image.settings.width} × {image.settings.height} · {image.settings.steps}{' '}
        {t('steps', 'bước')} · Seed {image.settings.seed}
      </figcaption>
    </figure>
  );
}

export default function ImageStudio({ t }: { t: Translate }) {
  const [status, setStatus] = useState<Status | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [pollError, setPollError] = useState('');
  const [prompt, setPrompt] = useState('');
  const [negativePrompt, setNegativePrompt] = useState('');
  const [checkpoint, setCheckpoint] = useState('');
  const [size, setSize] = useState('512x512');
  const [steps, setSteps] = useState(20);
  const [seed, setSeed] = useState('');
  const [job, setJob] = useState<ImageGenerationJob | null>(null);
  const [images, setImages] = useState<GeneratedImage[]>([]);
  const [selected, setSelected] = useState<GeneratedImage | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const busy = submitting || job?.status === 'generating';
  const message = (error: unknown) => (error instanceof Error ? error.message : 'Request failed');
  async function refresh() {
    setLoading(true);
    setError('');
    try {
      const [state, gallery] = await Promise.all([
        api<Status>('/images/status'),
        api<GeneratedImage[]>('/images')
      ]);
      setStatus(state);
      setImages(gallery);
      setCheckpoint((current) =>
        state.checkpoints.includes(current) ? current : (state.checkpoints[0] ?? '')
      );
      setJob((current) => state.activeJob ?? (current?.status === 'generating' ? null : current));
      setSelected((current) =>
        current && gallery.some((image) => image.id === current.id) ? current : (gallery[0] ?? null)
      );
    } catch (error) {
      setError(message(error));
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => {
    void refresh();
  }, []);
  useEffect(() => {
    if (job?.status !== 'generating') return;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    const tick = async () => {
      try {
        const next = await api<ImageGenerationJob>(
          `/images/jobs/${job.id}`,
          'GET',
          undefined,
          controller.signal
        );
        if (controller.signal.aborted) return;
        setJob(next);
        setPollError('');
        if (next.image) {
          setSelected(next.image);
          setImages((current) => [
            next.image!,
            ...current.filter((image) => image.id !== next.image!.id)
          ]);
        }
        if (next.status !== 'generating') {
          setCancelling(false);
          return;
        }
      } catch (error) {
        if (controller.signal.aborted) return;
        if (message(error).includes('Image job not found')) {
          setPollError('');
          setJob({
            ...job,
            status: 'failed',
            error:
              'The server no longer tracks this request. Check ComfyUI and refresh the gallery.',
            image: null
          });
          setCancelling(false);
          return;
        }
        setPollError(message(error)); // Clear only polling errors on recovery.
      }
      timer = setTimeout(() => {
        void tick();
      }, 1500);
    };
    void tick();
    const elapsedTimer = setInterval(
      () => setElapsed(Math.max(0, Math.floor((Date.now() - Date.parse(job.createdAt)) / 1000))),
      1000
    );
    return () => {
      controller.abort();
      clearTimeout(timer);
      clearInterval(elapsedTimer);
    };
  }, [job?.id, job?.status]);
  async function generate(event: React.FormEvent) {
    event.preventDefault();
    setSubmitting(true);
    setError('');
    setPollError('');
    setCancelling(false);
    setElapsed(0);
    const [width, height] = size.split('x').map(Number);
    try {
      setJob(
        await api<ImageGenerationJob>('/images/jobs', 'POST', {
          prompt,
          negativePrompt,
          checkpoint,
          width,
          height,
          steps,
          ...(seed === '' ? {} : { seed: Number(seed) })
        })
      );
    } catch (error) {
      setError(message(error));
    } finally {
      setSubmitting(false);
    }
  }
  async function cancel() {
    if (!job) return;
    setCancelling(true);
    try {
      await api(`/images/jobs/${job.id}/cancel`, 'POST', {});
    } catch (error) {
      setError(message(error));
      setCancelling(false);
    }
  }
  async function remove() {
    if (
      !selected ||
      !window.confirm(
        t(
          'Delete this image from LocalKnowledge? The ComfyUI copy is retained.',
          'Xóa ảnh này khỏi LocalKnowledge? Bản trong ComfyUI vẫn được giữ.'
        )
      )
    )
      return;
    try {
      await api(`/images/${selected.id}`, 'DELETE');
      const next = images.filter((image) => image.id !== selected.id);
      setImages(next);
      setSelected(next[0] ?? null);
    } catch (error) {
      setError(message(error));
    }
  }
  return (
    <section className="image-studio">
      <div className="page-heading">
        <div>
          <h1>{t('Create an image', 'Tạo ảnh')}</h1>
          <p>
            {t(
              'Describe your idea. Generate it on your machine.',
              'Mô tả ý tưởng. Tạo ảnh trên máy của bạn.'
            )}
          </p>
        </div>
        <Button
          variant="outline"
          disabled={loading}
          onClick={() => {
            void refresh();
          }}
        >
          <RefreshCw size={16} />
          {t('Check connection', 'Kiểm tra kết nối')}
        </Button>
      </div>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {pollError && (
        <p className="error" role="alert">
          {pollError}
        </p>
      )}
      <div className="image-engine-status" role="status">
        {loading
          ? t('Checking local image engine…', 'Đang kiểm tra công cụ tạo ảnh local…')
          : status?.available
            ? `${t('ComfyUI connected', 'Đã kết nối ComfyUI')} · ${status.checkpoints.length} ${t('local checkpoints', 'checkpoint trên máy')}`
            : t('ComfyUI is not connected yet.', 'Chưa kết nối ComfyUI.')}
      </div>
      {!loading && (!status?.available || !status.checkpoints.length) && (
        <div className="image-setup">
          <h2>{t('Set up the local image engine', 'Chuẩn bị công cụ tạo ảnh local')}</h2>
          <p>
            {t(
              'Install ComfyUI and a compatible SD1.x/SDXL safetensors checkpoint, start it on 127.0.0.1:8188, then check the connection. Nothing is downloaded automatically.',
              'Cài ComfyUI và checkpoint SD1.x/SDXL dạng safetensors, chạy ở 127.0.0.1:8188 rồi kiểm tra kết nối. Ứng dụng không tự tải model.'
            )}
          </p>
          <p>
            {t(
              'CPU generation can be slow. Start with 512 × 512; larger images need more memory.',
              'Chạy bằng CPU có thể chậm. Bắt đầu với 512 × 512; ảnh lớn cần nhiều bộ nhớ hơn.'
            )}
          </p>
          <a href={t('/docs/image-generation', '/docs/vi/image-generation')}>
            {t('Open setup guide', 'Xem hướng dẫn cài đặt')}
          </a>
        </div>
      )}
      <div className="image-workspace">
        <form
          className="image-controls"
          onSubmit={(event) => {
            void generate(event);
          }}
        >
          <label className="field">
            <span>{t('Describe the image', 'Mô tả ảnh')}</span>
            <textarea
              rows={6}
              required
              maxLength={4000}
              value={prompt}
              disabled={busy}
              onChange={(event) => setPrompt(event.target.value)}
              placeholder={t(
                'A quiet reading room, morning light through the window, watercolor…',
                'Một góc đọc sách yên tĩnh, nắng sớm qua cửa sổ, phong cách màu nước…'
              )}
            />
          </label>
          <small>
            {t(
              'Only this description is sent to ComfyUI. Your documents and chats are not included. Most SD checkpoints work best with English prompts.',
              'Chỉ mô tả này được gửi tới ComfyUI, không kèm tài liệu hay hội thoại. Phần lớn checkpoint SD hiểu prompt tiếng Anh tốt hơn.'
            )}
          </small>
          <label className="field">
            <span>{t('Local checkpoint', 'Checkpoint trên máy')}</span>
            <select
              required
              value={checkpoint}
              disabled={busy || loading || !status?.checkpoints.length}
              onChange={(event) => setCheckpoint(event.target.value)}
            >
              {!checkpoint && <option value="">{t('No model available', 'Chưa có model')}</option>}
              {status?.checkpoints.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>{t('Image size', 'Kích thước ảnh')}</span>
            <select value={size} disabled={busy} onChange={(event) => setSize(event.target.value)}>
              <option value="512x512">512 × 512 — {t('Square', 'Vuông')}</option>
              <option value="768x512">768 × 512 — {t('Landscape', 'Ngang')}</option>
              <option value="512x768">512 × 768 — {t('Portrait', 'Dọc')}</option>
              <option value="1024x1024">
                1024 × 1024 — {t('More memory', 'Cần nhiều bộ nhớ')}
              </option>
            </select>
          </label>
          <details>
            <summary>{t('Advanced options', 'Tùy chọn nâng cao')}</summary>
            <div className="image-advanced">
              <label className="field">
                <span>{t('Avoid in the image', 'Nội dung cần tránh')}</span>
                <textarea
                  rows={2}
                  maxLength={2000}
                  value={negativePrompt}
                  disabled={busy}
                  onChange={(event) => setNegativePrompt(event.target.value)}
                />
              </label>
              <label className="field">
                <span>{t('Sampling steps', 'Số bước tạo ảnh')}</span>
                <input
                  type="number"
                  min={1}
                  max={40}
                  required
                  value={steps}
                  disabled={busy}
                  onChange={(event) => setSteps(Number(event.target.value))}
                />
              </label>
              <label className="field">
                <span>{t('Seed (empty = random)', 'Seed (để trống = ngẫu nhiên)')}</span>
                <input
                  type="number"
                  min={0}
                  max={4294967295}
                  value={seed}
                  disabled={busy}
                  onChange={(event) => setSeed(event.target.value)}
                />
              </label>
            </div>
          </details>
          <Button
            type="submit"
            disabled={busy || loading || !status?.available || !checkpoint || !prompt.trim()}
          >
            <ImagePlus size={18} />
            {busy ? t('Generating…', 'Đang tạo…') : t('Generate image', 'Tạo ảnh')}
          </Button>
          {busy && (
            <div className="image-progress" role="status">
              <p>
                {t('Waiting for ComfyUI', 'Đang chờ ComfyUI')} · {elapsed}s
              </p>
              <small>
                {t(
                  'This includes queue time. You can leave this page and return.',
                  'Bao gồm thời gian chờ trong hàng đợi. Bạn có thể chuyển trang rồi quay lại.'
                )}
              </small>
              <Button
                type="button"
                variant="outline"
                disabled={!job || cancelling}
                onClick={() => {
                  void cancel();
                }}
              >
                {cancelling ? t('Stopping…', 'Đang dừng…') : t('Stop waiting', 'Dừng chờ')}
              </Button>
            </div>
          )}
          {job?.error && (
            <p className="error" role="alert">
              {t(
                'Request ended. ComfyUI may need attention.',
                'Yêu cầu đã kết thúc. Có thể cần kiểm tra ComfyUI.'
              )}{' '}
              {job.error}
            </p>
          )}
        </form>
        <div className="image-result">
          {selected ? (
            <>
              <ImagePreview image={selected} t={t} />
              <p className="image-prompt">{selected.settings.prompt}</p>
              <div className="toolbar">
                <Button
                  variant="outline"
                  onClick={() => {
                    void download(`/images/${selected.id}/file`, `image-${selected.id}.png`).catch(
                      (error) => setError(message(error))
                    );
                  }}
                >
                  <Download size={16} />
                  {t('Download PNG', 'Tải PNG')}
                </Button>
                <Button
                  variant="ghost"
                  onClick={() => {
                    void remove();
                  }}
                >
                  <Trash2 size={16} />
                  {t('Delete', 'Xóa ảnh')}
                </Button>
              </div>
              <small>
                {t(
                  'AI-generated image, not a verified document source. PNG metadata can include the prompt.',
                  'Ảnh do AI tạo, không phải nguồn tài liệu đã kiểm chứng. Metadata PNG có thể chứa prompt.'
                )}
              </small>
            </>
          ) : (
            <div className="image-placeholder">
              <ImagePlus size={36} aria-hidden="true" />
              <h2>{t('Your image will appear here', 'Ảnh của bạn sẽ xuất hiện ở đây')}</h2>
              <p>
                {t(
                  'Enter a description and generate your first image when the local engine is ready.',
                  'Nhập mô tả và tạo ảnh đầu tiên khi công cụ local đã sẵn sàng.'
                )}
              </p>
            </div>
          )}
        </div>
      </div>
      {images.length > 0 && (
        <section className="image-history">
          <h2>{t('Saved on this machine', 'Đã lưu trên máy')}</h2>
          <div className="image-history-list">
            {images.map((image) => (
              <button
                key={image.id}
                type="button"
                aria-pressed={selected?.id === image.id}
                onClick={() => setSelected(image)}
              >
                <span>{image.settings.prompt}</span>
                <small>
                  {image.settings.width} × {image.settings.height} ·{' '}
                  {new Date(image.createdAt).toLocaleString()}
                </small>
              </button>
            ))}
          </div>
        </section>
      )}
    </section>
  );
}
