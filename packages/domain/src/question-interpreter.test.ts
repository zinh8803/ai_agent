import { afterEach, expect, it, vi } from 'vitest';
import { OllamaChatProvider } from '@zinh8803/providers';
import { QuestionInterpreter, normalizeQuestion } from './question-interpreter.js';
const input = { question: 'xemchitietdonhang', model: 'local', useModel: true,
  knowledgeBase: { name: 'Luận văn bán hoa', domain: 'website' } };
afterEach(() => { vi.restoreAllMocks(); vi.useRealTimers(); });
function setup(content: string) {
  const provider = new OllamaChatProvider();
  const generate = vi.spyOn(provider, 'generate').mockResolvedValue({
    content, model: 'local', promptTokens: 0, completionTokens: 0, durationMs: 0
  });
  return { interpreter: new QuestionInterpreter(provider), generate };
}
it('normalizes chat shorthand and common glued words without touching code', () => {
  expect(normalizeQuestion('  xinchao  tks  tomtat luanvan banhoa  ')).toBe('xin chào cảm ơn tóm tắt luận văn bán hoa');
  expect(normalizeQuestion('tomtatluanvanbanhoa')).toBe('tóm tắt luận văn bán hoa');
  expect(normalizeQuestion('getUserById API_v2 4317')).toBe('getUserById API_v2 4317');
});
it('uses scoped local model interpretation for glued input', async () => {
  const { interpreter, generate } = setup('{"question":"tóm tắt luận văn bán hoa","needsClarification":false}');
  expect(await interpreter.interpret(input)).toEqual({ question: 'tóm tắt luận văn bán hoa', needsClarification: false });
  expect(generate.mock.calls[0]?.[0].messages[1]?.content).toContain('Luận văn bán hoa');
});
it('asks rather than expanding ambiguous abbreviations', async () => {
  const { interpreter } = setup('{"question":"PT là gì?","needsClarification":true}');
  expect((await interpreter.interpret({ ...input, question: 'PT là gì?' })).needsClarification).toBe(true);
});
it.each(['bad json', '{"question":42}', '{"question":"port 9999","needsClarification":false}',
  '{"question":"port 4317","needsClarification":false}'])('rejects malformed output or changed numbers/negation: %s', async (content) => {
  const { interpreter } = setup(content);
  const question = 'API không dùng port 4317';
  expect((await interpreter.interpret({ ...input, question })).question).toBe(question);
});
it('does not call models for Lite, ordinary questions, code or URLs', async () => {
  const { interpreter, generate } = setup('{}');
  await interpreter.interpret({ ...input, useModel: false });
  for (const question of ['Tóm tắt luận văn bán hoa', 'https://example.com/API', '`getUserById` API'])
    await interpreter.interpret({ ...input, question });
  expect(generate).not.toHaveBeenCalled();
});
it('propagates caller cancellation even if provider ignores it', async () => {
  const { interpreter, generate } = setup('{}');
  generate.mockImplementation(() => new Promise(() => {}));
  // AbortSignal.timeout uses native timers; use a caller abort to verify a non-cooperative provider.
  const controller = new AbortController();
  const pending = interpreter.interpret({ ...input, signal: controller.signal });
  const rejection = expect(pending).rejects.toThrow();
  controller.abort();
  await rejection;
});

it('falls back when the interpretation deadline expires', async () => {
  const deadline = new AbortController();
  vi.spyOn(AbortSignal, 'timeout').mockReturnValue(deadline.signal);
  const { interpreter, generate } = setup('{}');
  generate.mockImplementation(() => new Promise(() => {}));
  const pending = interpreter.interpret(input);
  deadline.abort();
  expect(await pending).toEqual({ question: input.question, needsClarification: false });
});
