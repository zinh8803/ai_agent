import os from 'node:os';
import path from 'node:path';
import { mkdir, mkdtemp, writeFile, rm } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import { createLocalKnowledgeRuntime } from '../packages/sdk/dist/index.js';

const { values } = parseArgs({
  args: process.argv.slice(2).filter((arg) => arg !== '--'),
  options: {
    mode: { type: 'string', default: 'lite' },
    model: { type: 'string', default: 'qwen3:4b' },
    'embedding-model': { type: 'string', default: 'bge-m3' },
    samples: { type: 'string', default: '5' },
    output: { type: 'string' }
  }
});
if (!['lite', 'standard'].includes(values.mode)) throw new Error('mode must be lite or standard');
const sampleCount = Number(values.samples);
if (!Number.isInteger(sampleCount) || sampleCount < 1 || sampleCount > 50)
  throw new Error('samples must be 1–50');
const mode = values.mode as 'lite' | 'standard';
const dataDir = await mkdtemp(path.join(os.tmpdir(), 'lka-bench-'));
const runtime = createLocalKnowledgeRuntime({ dataDir, maxExecutionTimeMs: 120000 });
const controller = new AbortController();
const interrupt = () => controller.abort();
process.on('SIGINT', interrupt);
const startedAt = new Date().toISOString();
let peakRss = process.memoryUsage().rss;
let minimumFree = os.freemem();
const timer = setInterval(() => {
  peakRss = Math.max(peakRss, process.memoryUsage().rss);
  minimumFree = Math.min(minimumFree, os.freemem());
}, 100);
const samples: Array<Record<string, unknown>> = [];
const modelResidency: unknown[] = [];
let importMs = 0;
let failure: string | null = null;
let modelInfo: unknown = null;
const baseUrl = process.env.LKA_OLLAMA_BASE_URL ?? 'http://127.0.0.1:11434';
try {
  if (mode === 'standard') {
    const status = await runtime.checkModelStatus(controller.signal);
    modelInfo = status;
    if (
      !status.available ||
      !(await runtime.chatProvider.hasModel(values.model, controller.signal)) ||
      !(await runtime.chatProvider.hasModel(values['embedding-model'], controller.signal))
    )
      throw new Error(
        'Standard benchmark requires the selected chat and embedding models installed in Ollama; no automatic downloads'
      );
  }
  const kb = runtime.createKnowledgeBase({
    name: 'Measured local corpus',
    embeddingModel: mode === 'standard' ? values['embedding-model'] : null
  });
  const importStart = performance.now();
  for (let index = 0; index < 32; index++) {
    await runtime.importDocumentBuffer({
      knowledgeBaseId: kb.id,
      filename: `service-${index}.md`,
      signal: controller.signal,
      content: Buffer.from(
        `# Service A${index}\n\nService A${index} listens on port ${4300 + index}.\n\nService A${index} retains backups for ${7 + index} days.\n\nDịch vụ A${index} lưu bản sao trong ${7 + index} ngày.\n\nBackups are local database snapshots. Copy the entire data directory to preserve source files as well.`
      )
    });
  }
  importMs = performance.now() - importStart;
  const agent = runtime.createAgent({
    name: 'Measured assistant',
    knowledgeBaseId: kb.id,
    mode,
    model: values.model,
    contextLength: 4096,
    maxOutputTokens: 256,
    enableConversationMemory: false,
    systemInstructions:
      'Answer the question briefly using only provided sources. Include citations [1], [2]. If unknown, say evidence is insufficient.'
  });
  for (let index = 0; index < sampleCount; index++) {
    const id = index % 3;
    const question = `What port does Service A${id} listen on?`;
    const begin = performance.now();
    let firstTokenMs: number | null = null;
    const result = await runtime.ask({
      agentId: agent.id,
      question,
      signal: controller.signal,
      onToken: () => {
        firstTokenMs ??= performance.now() - begin;
      }
    });
    samples.push({
      index,
      question,
      durationMs: performance.now() - begin,
      firstTokenMs,
      answer: result.answer,
      expectedPort: 4300 + id,
      containsExpectedPort: result.answer.includes(String(4300 + id)),
      verifiedCitations: result.citations.filter((citation) => citation.verified).length,
      retrievedChunks: result.retrievedChunks.length,
      insufficientEvidence: result.insufficientEvidence,
      tokenUsage: result.tokenUsage
    });
    if (mode === 'standard') {
      try {
        modelResidency.push(
          await (await fetch(`${baseUrl}/api/ps`, { signal: AbortSignal.timeout(5000) })).json()
        );
      } catch {
        modelResidency.push({ unavailable: true });
      }
    }
    console.log(
      `${mode}: sample ${index + 1}/${sampleCount}, ${Math.round(performance.now() - begin)} ms`
    );
  }
} catch (error) {
  failure = error instanceof Error ? error.message : String(error);
  process.exitCode = 1;
} finally {
  clearInterval(timer);
  process.removeListener('SIGINT', interrupt);
  const durations = samples.map((sample) => Number(sample.durationMs)).sort((a, b) => a - b);
  const report = {
    schemaVersion: 1,
    startedAt,
    completedAt: new Date().toISOString(),
    mode,
    failure,
    hardware: {
      platform: process.platform,
      arch: process.arch,
      node: process.version,
      cpu: os.cpus()[0]?.model,
      logicalCpus: os.cpus().length,
      totalMemoryBytes: os.totalmem()
    },
    configuration: {
      chatModel: mode === 'standard' ? values.model : null,
      embeddingModel: mode === 'standard' ? values['embedding-model'] : null,
      documents: 32,
      contextLength: 4096,
      maxOutputTokens: 256,
      sampleCount
    },
    modelInfo,
    importMs,
    medianMs: durations[Math.floor(durations.length / 2)] ?? null,
    p95Ms: durations[Math.max(0, Math.ceil(durations.length * 0.95) - 1)] ?? null,
    nodePeakRssBytes: Math.max(peakRss, process.resourceUsage().maxRSS * 1024),
    hostMinimumFreeMemoryBytes: minimumFree,
    ollamaResidencySamples: modelResidency,
    caveats: [
      'First query may include model loading; later queries may benefit from caches.',
      'Node RSS excludes Ollama/GPU. Host memory includes other applications. Ollama residency is sampled, not peak process/GPU usage.',
      'Expected-port substring checks and citation counts are not comprehensive answer-quality evaluation.',
      'A run on this host does not certify 8 GB or 16 GB minimum hardware.'
    ],
    samples
  };
  const output = path.resolve(values.output ?? `benchmarks/${mode}.json`);
  await mkdir(path.dirname(output), { recursive: true });
  await writeFile(output, JSON.stringify(report, null, 2) + '\n');
  runtime.close();
  if (
    path.dirname(dataDir) !== path.resolve(os.tmpdir()) ||
    !path.basename(dataDir).startsWith('lka-bench-')
  )
    console.error('Unexpected cleanup path; temporary data retained');
  else await rm(dataDir, { recursive: true, force: true });
  console.log(`Report: ${output}`);
  if (failure) console.error(failure);
}
