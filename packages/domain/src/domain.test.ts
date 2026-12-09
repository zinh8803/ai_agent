import { describe, expect, it } from 'vitest';
import type { DomainGuardInput, RetrievedChunk } from '@zinh8803/shared';
import { DomainGuard } from './index.js';

const guard = new DomainGuard();
const base: DomainGuardInput = {
  question: 'Yii2 routing',
  knowledgeBase: { id: 'kb', name: 'Guide', domain: 'PHP Yii2 Framework' },
  strictDomainMode: true,
  allowGeneralKnowledge: false,
  language: 'vi',
  retrievedChunks: []
};
function evidence(knowledgeBaseId: string, content: string): RetrievedChunk {
  return {
    chunk: {
      id: 'chunk',
      documentId: 'doc',
      knowledgeBaseId,
      chunkIndex: 0,
      content,
      heading: null,
      pageNumber: null,
      startOffset: 0,
      endOffset: content.length,
      tokenCount: 10,
      embeddingModelVersion: null,
      createdAt: ''
    },
    documentName: 'guide.md',
    score: 1,
    source: 'keyword'
  };
}

describe('DomainGuard', () => {
  it.each(['Xin chào!', 'Cảm ơn bạn.', 'Hello', 'Thank you'])(
    'handles standalone conversation: %s',
    (question) => {
      expect(guard.evaluate({ ...base, question }).classification).toBe('conversational');
    }
  );
  it.each(['Giải thích thêm', 'Help me', '  '])('asks for clarification: %s', (question) => {
    expect(guard.evaluate({ ...base, question })).toMatchObject({
      classification: 'ambiguous',
      action: 'respond'
    });
  });
  it('distinguishes missing domain knowledge from unrelated questions', () => {
    expect(guard.evaluate(base).classification).toBe('insufficient_knowledge');
    expect(guard.evaluate({ ...base, question: 'Dự báo thời tiết ngày mai?' })).toMatchObject({
      classification: 'out_of_domain',
      action: 'respond'
    });
  });
  it('defers unknown scope until retrieval and accepts relevant scoped evidence', () => {
    expect(
      guard.evaluate({ ...base, question: 'Configure routing', retrievedChunks: undefined }).action
    ).toBe('continue');
    expect(
      guard.evaluate({
        ...base,
        question: 'Configure routing',
        retrievedChunks: [evidence('kb', 'Configure routing using URL rules.')]
      }).classification
    ).toBe('in_domain');
  });
  it('ignores foreign KB evidence, unrelated chunks and shared stop words', () => {
    for (const chunk of [
      evidence('other', 'Yii2 routing'),
      evidence('kb', 'The weather is fine')
    ]) {
      expect(guard.evaluate({ ...base, retrievedChunks: [chunk] }).classification).toBe(
        'insufficient_knowledge'
      );
    }
  });
  it('enforces strict mode even with general knowledge enabled', () => {
    expect(guard.evaluate({ ...base, allowGeneralKnowledge: true }).action).toBe('respond');
    expect(
      guard.evaluate({ ...base, strictDomainMode: false, allowGeneralKnowledge: true }).action
    ).toBe('continue');
    expect(guard.evaluate({ ...base, strictDomainMode: false }).action).toBe('respond');
  });
  it('preserves semantic synonym matches without lexical overlap', () => {
    const chunk = evidence('kb', 'Employees receive eight hours of leave.');
    chunk.source = 'hybrid';
    expect(
      guard.evaluate({ ...base, question: 'Nghỉ phép bao lâu?', retrievedChunks: [chunk] })
        .classification
    ).toBe('in_domain');
    expect(
      guard.evaluate({
        ...base,
        knowledgeBase: { ...base.knowledgeBase, domain: 'general' },
        question: 'Weather?'
      }).classification
    ).toBe('insufficient_knowledge');
  });
  it('normalizes Vietnamese NFC and does not mistake a greeting prefix for small talk', () => {
    expect(guard.evaluate({ ...base, question: 'Xin chào'.normalize('NFD') }).classification).toBe(
      'conversational'
    );
    expect(
      guard.evaluate({ ...base, question: 'Hello, explain Yii2 routing' }).classification
    ).toBe('insufficient_knowledge');
  });
  it('does not infer a domain from a KB display name and returns English feedback', () => {
    expect(
      guard.evaluate({ ...base, knowledgeBase: { ...base.knowledgeBase, domain: '' } })
        .classification
    ).toBe('insufficient_knowledge');
    expect(
      guard.evaluate({ ...base, language: 'en', question: 'Weather forecast?' }).message
    ).toContain('outside my current knowledge scope');
  });
});

it.each(['xinchao', 'xin chao ban nhe', 'cám ơn bạn', 'camon', 'tks', 'thx', 'thanks a lot', 'tạm biệt nhé', 'ok'])('understands standalone social input: %s', (question) => {
  expect(guard.evaluate({ ...base, question }).classification).toBe('conversational');
});
it('responds to thanks and goodbye appropriately instead of greeting again', () => {
  expect(guard.evaluate({ ...base, question: 'tks' }).message).toContain('Không có gì');
  expect(guard.evaluate({ ...base, question: 'bye' }).message).toContain('Tạm biệt');
});
it.each(['xinchao giải thích API', 'cảm ơn, nhưng tôi cần tìm routing'])('does not swallow a substantive question after social text: %s', (question) => {
  expect(guard.evaluate({ ...base, question, retrievedChunks: undefined }).action).toBe('continue');
});
