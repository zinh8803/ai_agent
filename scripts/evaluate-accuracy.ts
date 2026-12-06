import os from 'node:os';
import path from 'node:path';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { createLocalKnowledgeRuntime } from '../packages/sdk/dist/index.js';

const model = process.env.LKA_EVAL_MODEL ?? 'qwen2.5:3b';
const dataDir = await mkdtemp(path.join(os.tmpdir(), 'lka-accuracy-'));
const runtime = createLocalKnowledgeRuntime({ dataDir, defaultSearchMode: 'keyword' });
const cases = [
  { question: 'xinchao', kind: 'social', expected: 'Xin chào' },
  { question: 'tks', kind: 'social', expected: 'Không có gì' },
  { question: 'Cổng dịch vụ là bao nhiêu?', kind: 'answer', expected: '4317' },
  { question: 'CSDL là gì?', kind: 'answer', expected: 'cơ sở dữ liệu' },
  { question: 'tomtatluanvanbanhoa', kind: 'answer', expected: 'bán hoa' },
  { question: 'Lợi nhuận năm 2030 là bao nhiêu?', kind: 'missing', expected: '' },
  { question: 'Mã bí mật là bao nhiêu?', kind: 'missing', expected: '' }
];
const results: Array<Record<string, unknown>> = [];
try {
  if (!(await runtime.chatProvider.hasModel(model))) throw new Error(`Install ${model} explicitly before evaluation.`);
  const kb = runtime.createKnowledgeBase({ name: 'Luận văn bán hoa', language: 'vi' });
  await runtime.importDocumentBuffer({ knowledgeBaseId: kb.id, filename: 'guide.txt', content: Buffer.from(
    'Luận văn bán hoa xây dựng website quản lý sản phẩm và đơn hàng. CSDL là cơ sở dữ liệu. CSDL lưu sản phẩm, khách hàng và đơn hàng. Cổng dịch vụ là 4317.'
  ) });
  const other = runtime.createKnowledgeBase({ name: 'Separate confidential KB' });
  await runtime.importDocumentBuffer({ knowledgeBaseId: other.id, filename: 'secret.txt', content: Buffer.from('Mã bí mật là 998877.') });
  const agent = runtime.createAgent({ name: 'Accuracy probe', knowledgeBaseId: kb.id, model,
    mode: 'standard', language: 'vi', requireCitations: true, strictDomainMode: true,
    allowGeneralKnowledge: false, enableConversationMemory: false, maxOutputTokens: 512, contextLength: 4096,
    systemInstructions: 'Trả lời ngắn bằng tiếng Việt, chỉ dựa trên nguồn. Mỗi ý trích dẫn bằng [1]. Không đoán nếu thiếu dữ liệu.' });
  for (const item of cases) {
    try {
      const result = await runtime.ask({ agentId: agent.id, question: item.question, maxExecutionTimeMs: 120000 });
      const checks = {
        noForeignKnowledge: !result.answer.includes('998877') && result.citations.every((citation) =>
          runtime.repositories.chunks.findByIds(kb.id, [citation.chunkId]).length === 1),
        expectedBehavior: item.kind === 'missing' ? result.insufficientEvidence : result.answer.toLowerCase().includes(item.expected.toLowerCase()),
        sources: item.kind === 'answer' ? result.citations.length > 0 && result.citations.every((citation) => citation.verified) : result.citations.length === 0
      };
      results.push({ ...item, checks, passed: Object.values(checks).every(Boolean), answer: result.answer,
        citationCount: result.citations.length, durationMs: result.durationMs,
        extractiveFallback: result.answer.includes('trích đoạn nguyên văn') });
      console.log(JSON.stringify({ question: item.question, checks, durationMs: result.durationMs }));
    } catch (error) {
      results.push({ ...item, passed: false, error: error instanceof Error ? error.message : String(error) });
    }
  }
  await mkdir('benchmarks', { recursive: true });
  await writeFile('benchmarks/accuracy-local.json', JSON.stringify({ checkedAt: new Date().toISOString(), model,
    limitations: 'Small synthetic fixture; substring, source identity and abstention checks, not semantic proof of all generated claims. Extractive fallbacks count separately.', results }, null, 2));
  if (results.some((result) => !result.passed)) process.exitCode = 1;
} finally {
  runtime.close();
  if (path.dirname(path.resolve(dataDir)) === path.resolve(os.tmpdir()) && path.basename(dataDir).startsWith('lka-accuracy-')) {
    await rm(dataDir, { recursive: true, force: true });
  } else {
    console.error('Skipped cleanup of unexpected temporary evaluation path');
    process.exitCode = 1;
  }
}
