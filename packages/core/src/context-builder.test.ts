import { afterEach, expect, it } from 'vitest';
import { SqliteDatabaseManager } from '@zinh8803/storage';
import { CitationEngine } from '@zinh8803/citations';
import type { LanguageCode } from '@zinh8803/shared';
import { ContextBuilder } from './context-builder.js';

const databases: SqliteDatabaseManager[] = [];
afterEach(() => { for (const database of databases.splice(0)) database.close(); });
it.each<[LanguageCode, LanguageCode, string]>([
  ['vi', 'en', 'Always write the answer in Vietnamese'],
  ['en', 'vi', 'Always write the answer in English'],
  ['auto', 'vi', 'Always write the answer in Vietnamese'],
  ['auto', 'en', 'Always write the answer in English'],
  ['auto', 'auto', 'Reply in the language of the current user question']
])('honors agent=%s and KB=%s over historical English answers', (language, kbLanguage, instruction) => {
  const database = new SqliteDatabaseManager({ dbPath: ':memory:' });
  databases.push(database);
  const repos = database.repositories;
  const kb = repos.knowledgeBases.create({ name: 'Thesis', language: kbLanguage });
  const agent = repos.agents.create({ name: 'Assistant', knowledgeBaseId: kb.id,
    language, systemInstructions: 'Custom instructions', enableConversationMemory: true });
  const conversation = repos.conversations.create(agent.id, 'Summary');
  const history = repos.conversations.addMessage({ conversationId: conversation.id,
    role: 'assistant', content: 'Here is an English summary.', runId: null, tokenCount: 8 });
  const messages = new ContextBuilder(new CitationEngine(repos.chunks)).buildMessages({
    agent, knowledgeBase: kb, question: 'Tóm tắt luận văn bằng năm ý chính.',
    retrievedChunks: [], historyMessages: [history]
  });
  expect(messages[0]?.content).toContain(instruction);
  expect(messages[0]?.content).toContain('takes precedence');
  expect(messages[0]?.content).toContain('Preserve code');
  expect(messages.some((message) => message.content === history.content)).toBe(true);
});
