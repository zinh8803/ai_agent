import {
  DeterministicTokenCounter,
  NotFoundError,
  ValidationError,
  type ConversationRepository,
  type ConversationMemoryPort,
  type Message,
  type TokenCounter
} from '@zinh8803/shared';

export class ConversationMemory implements ConversationMemoryPort {
  constructor(
    private readonly repo: ConversationRepository,
    private readonly counter: TokenCounter = new DeterministicTokenCounter()
  ) {}
  private owned(id: string, agentId: string): void {
    const conversation = this.repo.findById(id);
    if (!conversation || conversation.agentId !== agentId)
      throw new NotFoundError('Conversation', id);
  }
  public window(id: string, agentId: string, budget: number): Message[] {
    this.owned(id, agentId);
    if (!Number.isFinite(budget) || budget < 0) throw new ValidationError('Invalid memory budget');
    const messages = this.repo.listMessages(id, 100);
    const selected: Message[] = [];
    let used = 0;
    for (const message of [...messages].reverse()) {
      const cost = this.counter.countTokens(message.content);
      if (selected.length === 12 || used + cost > budget) break;
      selected.unshift(message);
      used += cost;
    }
    // Bounded extractive summary of the older portion, never promoted to system instructions.
    const older = messages.slice(0, messages.length - selected.length);
    const summary = this.counter.truncateToTokens(
      older.map((message) => `${message.role}: ${message.content}`).join('\n'),
      Math.min(256, Math.floor(budget / 4))
    );
    this.repo.updateSummary(id, summary);
    if (summary && used + this.counter.countTokens(summary) <= budget)
      selected.unshift({
        id: 'summary',
        conversationId: id,
        role: 'user',
        content: summary,
        runId: null,
        tokenCount: this.counter.countTokens(summary),
        createdAt: ''
      });
    return selected;
  }
  public rename(id: string, agentId: string, title: string): void {
    this.owned(id, agentId);
    if (!title.trim()) throw new ValidationError('Empty title');
    this.repo.updateTitle(id, title.trim());
  }
  public delete(id: string, agentId: string): boolean {
    this.owned(id, agentId);
    return this.repo.delete(id);
  }
  public export(id: string, agentId: string, format: 'json' | 'markdown'): string {
    this.owned(id, agentId);
    const messages = this.repo.listMessages(id, 2147483647);
    return format === 'json'
      ? JSON.stringify(
          {
            conversation: this.repo.findById(id),
            messages: messages.map((message) => ({
              ...message,
              citations: this.repo.listCitationsByMessage(message.id)
            }))
          },
          null,
          2
        )
      : messages.map((message) => `## ${message.role}\n\n${message.content}`).join('\n\n');
  }
  public regenerationQuestion(id: string, agentId: string): string {
    this.owned(id, agentId);
    const message = [...this.repo.listMessages(id, 2147483647)]
      .reverse()
      .find((item) => item.role === 'user');
    if (!message) throw new ValidationError('No user question to regenerate');
    return message.content;
  }
}
