import { expect, it } from 'vitest';
import { SqliteDatabaseManager } from '@zinh8803/storage';
import { DeterministicTokenCounter } from '@zinh8803/shared';
import { ConversationMemory } from './index.js';

it('bounds memory, persists an extractive summary, exports and protects ownership', () => {
  const db = new SqliteDatabaseManager({ dbPath: ':memory:' });
  try {
    const repos = db.repositories;
    const kb = repos.knowledgeBases.create({ name: 'Guide' });
    const agent = repos.agents.create({ name: 'Expert', knowledgeBaseId: kb.id });
    const conversation = repos.conversations.create(agent.id);
    for (let i = 0; i < 20; i++)
      repos.conversations.addMessage({
        conversationId: conversation.id,
        role: i % 2 ? 'assistant' : 'user',
        content: `Message ${i} with information`,
        tokenCount: 0
      });
    const memory = new ConversationMemory(repos.conversations);
    const counter = new DeterministicTokenCounter();
    expect(
      memory
        .window(conversation.id, agent.id, 30)
        .reduce((sum, message) => sum + counter.countTokens(message.content), 0)
    ).toBeLessThanOrEqual(30);
    expect(repos.conversations.findById(conversation.id)?.summary).toBeTruthy();
    expect(() => memory.window(conversation.id, 'foreign', 30)).toThrow();
    expect(memory.regenerationQuestion(conversation.id, agent.id)).toContain('18');
    expect(JSON.parse(memory.export(conversation.id, agent.id, 'json')).messages).toHaveLength(20);
    memory.rename(conversation.id, agent.id, 'New title');
    expect(repos.conversations.findById(conversation.id)?.title).toBe('New title');
    expect(memory.delete(conversation.id, agent.id)).toBe(true);
  } finally {
    db.close();
  }
});
