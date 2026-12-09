import {
  AskInputSchema,
  RESPONSE_EFFORT_PRESETS,
  type AskOptions,
  type AskResult,
  type ChatProvider,
  type CitationEnginePort,
  DeterministicTokenCounter,
  type DomainGuardPort,
  type DomainGuardResult,
  type EventManagerPort,
  type EvidenceValidatorPort,
  type QueryRewriterPort,
  type QuestionInterpreterPort,
  ExecutionCancelledError,
  ExecutionTimeoutError,
  type KnowledgeBase,
  type Logger,
  NoopLogger,
  NotFoundError,
  OllamaUnavailableError,
  type OperatingMode,
  type RetrievedChunk,
  type Retriever,
  type StorageRepositories,
  type TokenCounter,
  type ToolRegistryPort,
  type ConversationMemoryPort,
  ValidationError,
  nowIso
} from '@zinh8803/shared';
import { ContextBuilder } from './context-builder.js';
import { EventManager } from './event-manager.js';
import { ExecutionLifecycle } from './lifecycle.js';
import { abortable, abortableStream } from './abortable.js';
import { expandedSearchQuery } from './expanded-search.js';

export interface AgentRuntimeDependencies {
  repositories: StorageRepositories;
  retriever: Retriever;
  citationEngine: CitationEnginePort;
  chatProvider?: ChatProvider;
  domainGuard?: DomainGuardPort;
  evidenceValidator?: EvidenceValidatorPort;
  queryRewriter?: QueryRewriterPort;
  questionInterpreter?: QuestionInterpreterPort;
  toolRegistry?: ToolRegistryPort;
  memory?: ConversationMemoryPort;
  eventManager?: EventManagerPort;
  tokenCounter?: TokenCounter;
  logger?: Logger;
  defaultMaxExecutionTimeMs?: number;
  maxConcurrentRuns?: number;
}

class AsyncSemaphore {
  private active = 0;
  private readonly queue: Array<{
    resolve: () => void;
    reject: (err: Error) => void;
  }> = [];

  constructor(private readonly maxConcurrency: number) {}

  public async acquire(signal?: AbortSignal): Promise<() => void> {
    if (signal?.aborted) {
      throw new ExecutionCancelledError();
    }

    if (this.active < this.maxConcurrency) {
      this.active++;
      return () => this.release();
    }

    return new Promise<() => void>((resolve, reject) => {
      const entry = {
        resolve: () => resolve(() => this.release()),
        reject
      };
      this.queue.push(entry);

      if (signal) {
        const onAbort = (): void => {
          const idx = this.queue.indexOf(entry);
          if (idx !== -1) {
            this.queue.splice(idx, 1);
            reject(new ExecutionCancelledError());
          }
        };
        signal.addEventListener('abort', onAbort, { once: true });
      }
    });
  }

  private release(): void {
    const next = this.queue.shift();
    if (next) {
      next.resolve();
    } else {
      this.active = Math.max(0, this.active - 1);
    }
  }
}

export class AgentRuntime {
  private readonly repos: StorageRepositories;
  private readonly retriever: Retriever;
  private readonly citationEngine: CitationEnginePort;
  private readonly chatProvider?: ChatProvider;
  private readonly domainGuard?: DomainGuardPort;
  private readonly evidenceValidator?: EvidenceValidatorPort;
  private readonly queryRewriter?: QueryRewriterPort;
  private readonly questionInterpreter?: QuestionInterpreterPort;
  private readonly toolRegistry?: ToolRegistryPort;
  private readonly memory?: ConversationMemoryPort;
  private readonly events: EventManagerPort;
  private readonly tokenCounter: TokenCounter;
  private readonly contextBuilder: ContextBuilder;
  private readonly logger: Logger;
  private readonly defaultMaxExecutionTimeMs: number;
  private readonly semaphore: AsyncSemaphore;
  private readonly activeRunControllers = new Map<string, AbortController>();

  constructor(deps: AgentRuntimeDependencies) {
    this.repos = deps.repositories;
    this.retriever = deps.retriever;
    this.citationEngine = deps.citationEngine;
    this.chatProvider = deps.chatProvider;
    this.domainGuard = deps.domainGuard;
    this.evidenceValidator = deps.evidenceValidator;
    this.queryRewriter = deps.queryRewriter;
    this.questionInterpreter = deps.questionInterpreter;
    this.toolRegistry = deps.toolRegistry;
    this.memory = deps.memory;
    this.events = deps.eventManager ?? new EventManager();
    this.tokenCounter = deps.tokenCounter ?? new DeterministicTokenCounter();
    this.contextBuilder = new ContextBuilder(this.citationEngine, this.tokenCounter);
    this.logger = deps.logger ?? new NoopLogger();
    this.defaultMaxExecutionTimeMs = deps.defaultMaxExecutionTimeMs ?? 120_000;
    this.semaphore = new AsyncSemaphore(Math.max(1, deps.maxConcurrentRuns ?? 1));
  }

  public getEventManager(): EventManagerPort {
    return this.events;
  }

  public cancelRun(runId: string): boolean {
    const controller = this.activeRunControllers.get(runId);
    if (!controller) {
      return false;
    }
    controller.abort();
    return true;
  }

  public async ask(rawOptions: AskOptions): Promise<AskResult> {
    const parsedInput = AskInputSchema.parse({
      agentId: rawOptions.agentId,
      question: rawOptions.question,
      conversationId: rawOptions.conversationId,
      modeOverride: rawOptions.modeOverride,
      responseEffort: rawOptions.responseEffort,
      answerStyle: rawOptions.answerStyle,
      topK: rawOptions.topK,
      maxExecutionTimeMs: rawOptions.maxExecutionTimeMs
    });

    const releaseSemaphore = await this.semaphore.acquire(rawOptions.signal);
    const startedAt = Date.now();

    try {
      let agent = this.repos.agents.findById(parsedInput.agentId);
      if (!agent) {
        throw new NotFoundError('Agent', parsedInput.agentId);
      }
      const effort = parsedInput.responseEffort ?? agent.responseEffort ?? 'custom';
      agent = { ...agent, responseEffort: effort };
      const budget = effort === 'custom' ? undefined : RESPONSE_EFFORT_PRESETS[effort];
      if (budget) agent = { ...agent, contextLength: budget.contextLength, maxOutputTokens: budget.maxOutputTokens };
      const retrievalTopK = budget ? Math.min(parsedInput.topK ?? budget.topK, budget.topK) : parsedInput.topK ?? 5;

      const kb = this.repos.knowledgeBases.findById(agent.knowledgeBaseId);
      if (!kb) {
        throw new NotFoundError('KnowledgeBase', agent.knowledgeBaseId);
      }

      const effectiveMode: OperatingMode = parsedInput.modeOverride ?? agent.mode;
      const expanded = parsedInput.answerStyle === 'expanded';
      if (expanded && effectiveMode === 'lite') throw new ValidationError('Expanded explanations require Standard or Agent mode. Lite does not generate examples.');
      if (expanded) agent = { ...agent, requireCitations: true };

      // Resolve or create conversation
      let conversation = parsedInput.conversationId
        ? this.repos.conversations.findById(parsedInput.conversationId)
        : null;
      if (parsedInput.conversationId && !conversation) {
        throw new NotFoundError('Conversation', parsedInput.conversationId);
      }
      if (conversation && conversation.agentId !== agent.id)
        throw new NotFoundError('Conversation', conversation.id);
      if (!conversation) {
        const autoTitle =
          parsedInput.question.length > 60
            ? `${parsedInput.question.slice(0, 57).trimEnd()}...`
            : parsedInput.question;
        conversation = this.repos.conversations.create(agent.id, autoTitle);
      }

      // Load prior history BEFORE inserting current user message
      let historyMessages = agent.enableConversationMemory
        ? (this.memory?.window(
            conversation.id,
            agent.id,
            Math.max(0, Math.floor(agent.contextLength / 4))
          ) ?? this.repos.conversations.listMessages(conversation.id, 12))
        : [];

      if (rawOptions.regenerate) {
        if (!parsedInput.conversationId)
          throw new ValidationError('Regeneration requires a conversation');
        const messages = this.repos.conversations.listMessages(conversation.id, 2147483647);
        const reverseIndex = [...messages]
          .reverse()
          .findIndex((message) => message.role === 'user');
        const lastUser = reverseIndex < 0 ? -1 : messages.length - 1 - reverseIndex;
        if (lastUser < 0 || messages[lastUser]?.content !== parsedInput.question)
          throw new ValidationError('Invalid regeneration question');
        const allowed = new Set(messages.slice(0, lastUser).map((message) => message.id));
        historyMessages = historyMessages.filter((message) => allowed.has(message.id));
      }

      // Create run & lifecycle state machine
      const run = this.repos.runs.create({
        agentId: agent.id,
        conversationId: conversation.id,
        mode: effectiveMode,
        question: parsedInput.question
      });

      if (!rawOptions.regenerate)
        this.repos.conversations.addMessage({
          conversationId: conversation.id,
          role: 'user',
          content: parsedInput.question,
          runId: run.id,
          tokenCount: this.tokenCounter.countTokens(parsedInput.question)
        });

      const lifecycle = new ExecutionLifecycle(run.id, this.repos.runs, this.events);
      lifecycle.transitionTo('Initializing');

      const runAbortController = new AbortController();
      this.activeRunControllers.set(run.id, runAbortController);

      const maxTimeMs = parsedInput.maxExecutionTimeMs ?? this.defaultMaxExecutionTimeMs;
      const timeoutController = new AbortController();
      const timeoutTimer = setTimeout(() => timeoutController.abort(), maxTimeMs);

      const signals: AbortSignal[] = [runAbortController.signal, timeoutController.signal];
      if (rawOptions.signal) {
        signals.push(rawOptions.signal);
      }
      const executionSignal = AbortSignal.any(signals);

      const responseLanguage = agent.language === 'auto' ? kb.language : agent.language;
      let understoodQuestion = parsedInput.question;
      let stepIndex = 0;

      try {
        const respondToPolicy = (decision: DomainGuardResult, attempts: number): AskResult => {
          const answer =
            decision.message ?? this.buildInsufficientEvidenceMessage(kb, responseLanguage);
          const insufficientEvidence = decision.classification === 'insufficient_knowledge';
          rawOptions.onToken?.(answer);
          const message = this.repos.conversations.addMessage({
            conversationId: conversation.id,
            role: 'assistant',
            content: answer,
            runId: run.id,
            tokenCount: this.tokenCounter.countTokens(answer)
          });
          const durationMs = Date.now() - startedAt;
          lifecycle.transitionTo('Completed', {
            retrievalAttempts: attempts,
            promptTokens: 0,
            completionTokens: 0,
            durationMs
          });
          this.events.emit({
            type: 'run_completed',
            runId: run.id,
            timestamp: nowIso(),
            data: {
              durationMs,
              insufficientEvidence,
              domainClassification: decision.classification
            }
          });
          return {
            runId: run.id,
            conversationId: conversation.id,
            messageId: message.id,
            answer,
            citations: [],
            retrievedChunks: [],
            mode: effectiveMode,
            status: 'Completed',
            insufficientEvidence,
            durationMs,
            tokenUsage: { promptTokens: 0, completionTokens: 0 }
          };
        };
        const evaluateDomain = (chunks?: RetrievedChunk[]): DomainGuardResult | undefined => {
          const decision = this.domainGuard?.evaluate({
            question: understoodQuestion,
            knowledgeBase: kb,
            strictDomainMode: agent.strictDomainMode,
            allowGeneralKnowledge: agent.allowGeneralKnowledge,
            language: responseLanguage,
            retrievedChunks: chunks
          });
          if (decision)
            this.repos.runs.addStep({
              runId: run.id,
              stepIndex: stepIndex++,
              type: 'analyze',
              payload: {
                classification: decision.classification,
                action: decision.action,
                phase: chunks === undefined ? 'before_retrieval' : 'after_retrieval'
              },
              durationMs: 0
            });
          return decision;
        };
        if (executionSignal.aborted) throw new ExecutionCancelledError();
        lifecycle.transitionTo('Analyzing');
        const initialDecision = evaluateDomain();
        if (initialDecision?.action === 'respond') return respondToPolicy(initialDecision, 0);

        if (this.questionInterpreter) {
          const interpreted = await abortable(this.questionInterpreter.interpret({
            question: understoodQuestion, model: agent.model, useModel: effectiveMode !== 'lite',
            knowledgeBase: { name: kb.name, domain: kb.domain }, signal: executionSignal
          }), executionSignal);
          this.repos.runs.addStep({ runId: run.id, stepIndex: stepIndex++, type: 'analyze',
            payload: { phase: 'interpret_question', original: parsedInput.question,
              interpreted: interpreted.question, needsClarification: interpreted.needsClarification }, durationMs: 0 });
          if (interpreted.needsClarification) return respondToPolicy({
            classification: 'ambiguous', action: 'respond',
            message: responseLanguage === 'en' ? 'Could you clarify the abbreviation or the phrase you meant?' : 'Bạn có thể viết rõ từ viết tắt hoặc cụm từ bạn muốn hỏi không? Mình chưa chắc ý bạn.'
          }, 0);
          understoodQuestion = interpreted.question;
          const decision = evaluateDomain();
          if (decision?.action === 'respond') return respondToPolicy(decision, 0);
        }

        const toolEvidence: RetrievedChunk[] = [];
        const toolCalls =
          rawOptions.toolCalls ??
          (effectiveMode === 'agent' && agent.enabledTools.includes('search_knowledge')
            ? [{ name: 'search_knowledge', input: { query: understoodQuestion } }]
            : []);
        if (toolCalls.length > 5 || (toolCalls.length > 0 && effectiveMode !== 'agent'))
          throw new ValidationError('Tool calls require Agent Mode and are limited to five');
        for (const call of toolCalls) {
          if (!this.toolRegistry) throw new ValidationError('Tool registry unavailable');
          const toolStart = Date.now();
          const output = await abortable(
            this.toolRegistry.execute(call.name, call.input, {
              knowledgeBaseId: kb.id,
              enabledTools: agent.enabledTools,
              signal: executionSignal
            }),
            executionSignal
          );
          const ids = Array.isArray(output)
            ? output.flatMap((item: unknown) =>
                typeof item === 'object' &&
                item !== null &&
                'id' in item &&
                typeof item.id === 'string'
                  ? [item.id]
                  : []
              )
            : [];
          if (
            call.name === 'read_document' &&
            typeof output === 'object' &&
            output !== null &&
            'id' in output &&
            typeof output.id === 'string'
          ) {
            ids.push(
              ...this.repos.chunks.listByDocument(kb.id, output.id).map((chunk) => chunk.id)
            );
          }
          for (const chunk of this.repos.chunks.findByIds(kb.id, ids))
            toolEvidence.push({
              chunk,
              documentName:
                this.repos.documents
                  .listByKnowledgeBase(kb.id)
                  .find((doc) => doc.id === chunk.documentId)?.name ?? '',
              source: 'keyword',
              score: 0
            });
          this.repos.runs.addStep({
            runId: run.id,
            stepIndex: stepIndex++,
            type: 'tool',
            payload: { name: call.name, status: 'completed', chunkIds: ids },
            durationMs: Date.now() - toolStart
          });
        }
        this.repos.runs.updateStatus({
          runId: run.id,
          status: 'Analyzing',
          toolCallCount: toolCalls.length
        });
        let retrievalAttempts = 0;
        let retrievedChunks: RetrievedChunk[] = toolEvidence;
        let sufficient = false;
        const overviewQuestion = understoodQuestion.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();
        let query = /^(?:tom tat(?: nhung y chinh| y chinh| luan van nay)?|summari[sz]e(?: the main ideas)?)[.!?]*$/u.test(overviewQuestion)
          ? `${kb.name} mục tiêu phạm vi kết quả kết luận`
          : understoodQuestion;
        // Authorship is expressed through role labels, not usually the wording “ai làm”.
        // Keep the original question (including document names) in this scoped query.
        if (/(?:\bai\s+(?:lam|viet|thuc hien|huong dan)|\btac gia\b|\bnguoi thuc hien\b|\bwho\s+(?:wrote|authored|supervised)|\bauthor\b)/u.test(overviewQuestion)) {
          query = `${understoodQuestion} tác giả sinh viên thực hiện giảng viên hướng dẫn author supervisor`;
        }
        if (expanded) query = expandedSearchQuery(understoodQuestion);
        const previousQueries: string[] = [];
        const limit =
          effectiveMode === 'agent' ? Math.min(3, Math.max(1, agent.maxRetrievalAttempts)) : 1;
        const queryKey = (value: string): string =>
          value.normalize('NFC').trim().toLowerCase().replace(/\s+/gu, ' ');
        while (retrievalAttempts < limit) {
          if (executionSignal.aborted) throw new ExecutionCancelledError();
          if (!query.trim() || previousQueries.some((old) => queryKey(old) === queryKey(query)))
            break;
          previousQueries.push(query);
          retrievalAttempts++;
          lifecycle.transitionTo('Retrieving', { retrievalAttempts });
          const retrievalResult = await abortable(
            this.retriever.retrieve({
              knowledgeBaseId: kb.id,
              query,
              mode: effectiveMode === 'lite' ? 'keyword' : rawOptions.searchMode,
              topK: retrievalTopK,
              preferKeyword: effort === 'low',
              signal: executionSignal
            }),
            executionSignal
          );
          if (executionSignal.aborted) throw new ExecutionCancelledError();
          // Isolation is enforced even for injected retrievers.
          const candidates = retrievalResult.chunks.filter(
            ({ chunk }) => chunk.knowledgeBaseId === kb.id
          );
          retrievedChunks = [
            ...new Map(
              [...retrievedChunks, ...candidates].map((item) => [item.chunk.id, item])
            ).values()
          ];
          this.repos.runs.addStep({
            runId: run.id,
            stepIndex: stepIndex++,
            type: 'retrieve',
            payload: {
              query,
              attempt: retrievalAttempts,
              mode: retrievalResult.mode,
              chunkIds: candidates.map(({ chunk }) => chunk.id)
            },
            durationMs: retrievalResult.durationMs
          });
          this.events.emit({
            type: 'retrieval_completed',
            runId: run.id,
            timestamp: nowIso(),
            data: { chunkCount: candidates.length, attempt: retrievalAttempts }
          });
          lifecycle.transitionTo('Evaluating');
          const assessment =
            (effectiveMode === 'agent' || agent.requireCitations)
              ? this.evidenceValidator?.beforeGeneration({
                  knowledgeBaseId: kb.id,
                  question: understoodQuestion,
                  chunks: retrievedChunks
                })
              : undefined;
          if (assessment) retrievedChunks = assessment.chunks;
          // Standard checks source integrity, not global numeric agreement between excerpts.
          // Unrelated source statements can legitimately contain different numbers.
          sufficient = assessment
            ? effectiveMode === 'agent'
              ? assessment.sufficient
              : assessment.chunks.length > 0 && !assessment.issues.includes('invalid_source')
            : retrievedChunks.length > 0;
          this.repos.runs.addStep({
            runId: run.id,
            stepIndex: stepIndex++,
            type: 'evaluate',
            payload: { sufficient, issues: assessment?.issues ?? [], attempt: retrievalAttempts },
            durationMs: 0
          });
          if (sufficient || retrievalAttempts >= limit || !this.queryRewriter) break;
          const rewritten = await abortable(
            this.queryRewriter.rewrite({
              question: understoodQuestion,
              previousQueries,
              signal: executionSignal
            }),
            executionSignal
          );
          if (executionSignal.aborted) throw new ExecutionCancelledError();
          if (!rewritten) break;
          query = rewritten;
        }
        if (budget) retrievedChunks = retrievedChunks.slice(0, retrievalTopK);
        const domainDecision = evaluateDomain(retrievedChunks);
        if (domainDecision?.action === 'respond')
          return respondToPolicy(domainDecision, retrievalAttempts);
        if (
          !sufficient &&
          (effectiveMode === 'agent' ||
            effectiveMode === 'lite' ||
            agent.strictDomainMode ||
            agent.requireCitations ||
            !agent.allowGeneralKnowledge)
        ) {
          return respondToPolicy(
            { classification: 'insufficient_knowledge', action: 'respond', message: null },
            retrievalAttempts
          );
        }

        // Step 3: Generate response (Lite extractive vs Standard/Agent LLM)
        lifecycle.transitionTo('Generating');
        const genStartedAt = Date.now();
        let rawAnswer = '';
        let generationChunks = retrievedChunks;
        let promptTokens: number | null = null;
        let completionTokens: number | null = null;

        if (effectiveMode === 'lite') {
          rawAnswer = this.buildLiteModeAnswer(retrievedChunks, responseLanguage);
          rawOptions.onToken?.(rawAnswer);
        } else {
          if (!this.chatProvider) {
            throw new OllamaUnavailableError('http://127.0.0.1:11434');
          }

          const promptMessages = this.contextBuilder.buildMessages({
            agent,
            knowledgeBase: kb,
            answerStyle: parsedInput.answerStyle,
            question: understoodQuestion === parsedInput.question ? parsedInput.question : `${parsedInput.question}\nCách hiểu để tìm kiếm (cần đối chiếu nguồn): ${understoodQuestion}`,
            retrievedChunks,
            historyMessages,
            onSourcesSelected: (chunks) => {
              generationChunks = chunks;
            }
          });

          for await (const delta of abortableStream(this.chatProvider.stream({
            model: agent.model,
            messages: promptMessages,
            temperature: agent.temperature,
            contextLength: agent.contextLength,
            maxOutputTokens: agent.maxOutputTokens,
            timeoutMs: maxTimeMs,
            signal: executionSignal
          }), executionSignal)) {
            if (delta.token) {
              rawAnswer += delta.token;
              if (effectiveMode !== 'agent' && !expanded) rawOptions.onToken?.(delta.token);
              if (effectiveMode !== 'agent' && !expanded)
                this.events.emit({
                  type: 'token',
                  runId: run.id,
                  timestamp: nowIso(),
                  data: { token: delta.token }
                });
            }
            if (delta.done) {
              promptTokens = delta.promptTokens ?? null;
              completionTokens = delta.completionTokens ?? null;
            }
          }
        }

        this.repos.runs.addStep({
          runId: run.id,
          stepIndex: stepIndex++,
          type: 'generate',
          payload: {
            mode: effectiveMode,
            model: effectiveMode === 'lite' ? 'extractive-fts5' : agent.model,
            responseEffort: effort,
            answerStyle: parsedInput.answerStyle ?? 'grounded',
            contextLength: agent.contextLength,
            maxOutputTokens: agent.maxOutputTokens,
            sourceCount: generationChunks.length,
            promptTokens,
            completionTokens
          },
          durationMs: Date.now() - genStartedAt
        });

        // Step 4: Validate & verify citations against SQLite DB
        lifecycle.transitionTo('Validating');
        const valStartedAt = Date.now();
        // The app owns the boundary: generated explanations never become documentary citations.
        let illustration = expanded ? rawAnswer.trim() : '';
        if (expanded) {
          rawAnswer = this.buildLiteModeAnswer(generationChunks, responseLanguage, true);
        }
        let verification = this.citationEngine.verifyAndExtract({
          // Only app-owned markers identify citations; literal references in excerpts are data.
          answer: expanded ? generationChunks.map((_, index) => `[${index + 1}]`).join(' ') : rawAnswer,
          knowledgeBaseId: kb.id,
          retrievedChunks: generationChunks
        });

        if (expanded) {
          if (!generationChunks.length || verification.citations.length !== generationChunks.length || verification.invalidCitationNumbers.length) {
            return respondToPolicy({ classification: 'insufficient_knowledge', action: 'respond', message: null }, retrievalAttempts);
          }
          verification.cleanedAnswer = rawAnswer;
        }

        // Required citations are a final-output contract, not merely a prompt suggestion.
        if (effectiveMode !== 'agent' && agent.requireCitations &&
          (!verification.citations.length || verification.invalidCitationNumbers.length > 0)) {
          illustration = '';
          const currentSources = generationChunks.filter(({ chunk }) => {
            const actual = this.repos.chunks.findByIds(kb.id, [chunk.id])[0];
            return actual && actual.content === chunk.content && actual.documentId === chunk.documentId &&
              actual.pageNumber === chunk.pageNumber && actual.heading === chunk.heading;
          }).slice(0, 3);
          if (!currentSources.length) return respondToPolicy(
            { classification: 'insufficient_knowledge', action: 'respond', message: null }, retrievalAttempts
          );
          const notice = responseLanguage === 'en'
            ? 'The generated answer lacked valid citations. Here are original source excerpts (not a complete summary):'
            : 'Câu trả lời do model tạo chưa có trích dẫn hợp lệ. Dưới đây là trích đoạn nguyên văn từ nguồn (không phải bản tóm tắt đầy đủ):';
          verification = this.citationEngine.verifyAndExtract({
            answer: `${notice}\n\n${this.buildLiteModeAnswer(currentSources, responseLanguage)}`,
            knowledgeBaseId: kb.id, retrievedChunks: currentSources
          });
          this.repos.runs.addStep({ runId: run.id, stepIndex: stepIndex++, type: 'validate',
            payload: { fallback: 'source_excerpts', reason: 'required_citations_invalid_or_missing' }, durationMs: 0 });
        }

        if (executionSignal.aborted) throw new ExecutionCancelledError();
        if (effectiveMode === 'agent' && !expanded) {
          const assessment = this.evidenceValidator?.afterGeneration({
            knowledgeBaseId: kb.id,
            question: understoodQuestion,
            chunks: generationChunks,
            answer: rawAnswer
          });
          this.repos.runs.addStep({
            runId: run.id,
            stepIndex: stepIndex++,
            type: 'validate',
            payload: {
              supported: assessment?.supported ?? false,
              issues: assessment?.issues ?? ['validator_missing']
            },
            durationMs: Date.now() - valStartedAt
          });
          if (!assessment?.supported)
            return respondToPolicy(
              { classification: 'insufficient_knowledge', action: 'respond', message: null },
              retrievalAttempts
            );
          verification = assessment.verification;
          rawOptions.onToken?.(verification.cleanedAnswer);
          this.events.emit({
            type: 'token',
            runId: run.id,
            timestamp: nowIso(),
            data: { token: verification.cleanedAnswer }
          });
        }

        this.repos.runs.addStep({
          runId: run.id,
          stepIndex: stepIndex++,
          type: 'validate',
          payload: {
            verifiedCitationCount: verification.citations.length,
            invalidCitationNumbers: verification.invalidCitationNumbers
          },
          durationMs: Date.now() - valStartedAt
        });

        this.events.emit({
          type: 'citations_verified',
          runId: run.id,
          timestamp: nowIso(),
          data: {
            count: verification.citations.length,
            invalidNumbers: verification.invalidCitationNumbers
          }
        });

        if (expanded && illustration && verification.citations.length) {
          // Citation-looking markers in prose are not evidence for invented examples; preserve code arrays.
          illustration = illustration.split(/(```[\s\S]*?```|`[^`\n]*`)/gu).map((part, index) =>
            index % 2 ? part : part.replace(/(?<![\p{L}\p{N}_$\])])\[\d+(?:\s*,\s*\d+)*\](?!\s*(?:=|\[))/gu, '')).join('');
          const heading = responseLanguage === 'en'
            ? 'AI-generated illustration — not quoted from the documents; code has not been executed or tested.'
            : 'Ví dụ do AI tạo — không trích từ tài liệu; code chưa được chạy hoặc kiểm thử.';
          verification.cleanedAnswer = `${verification.cleanedAnswer}\n\n### ${heading}\n\n${illustration}`;
        }
        const assistantMessage = this.repos.conversations.addMessage({
          conversationId: conversation.id,
          role: 'assistant',
          content: verification.cleanedAnswer,
          runId: run.id,
          tokenCount: this.tokenCounter.countTokens(verification.cleanedAnswer)
        });

        const savedCitations = this.repos.conversations.saveCitations(
          assistantMessage.id,
          verification.citations
        );

        const durationMs = Date.now() - startedAt;
        lifecycle.transitionTo('Completed', {
          retrievalAttempts,
          promptTokens,
          completionTokens,
          durationMs
        });

        this.events.emit({
          type: 'run_completed',
          runId: run.id,
          timestamp: nowIso(),
          data: { durationMs, citationCount: savedCitations.length }
        });

        return {
          runId: run.id,
          conversationId: conversation.id,
          messageId: assistantMessage.id,
          answer: verification.cleanedAnswer,
          citations: savedCitations,
          retrievedChunks,
          mode: effectiveMode,
          status: 'Completed',
          insufficientEvidence: false,
          durationMs,
          tokenUsage: {
            promptTokens,
            completionTokens
          }
        };
      } catch (err) {
        const durationMs = Date.now() - startedAt;
        if (
          timeoutController.signal.aborted &&
          !rawOptions.signal?.aborted &&
          !runAbortController.signal.aborted
        ) {
          const timeoutErr = new ExecutionTimeoutError(maxTimeMs);
          lifecycle.transitionTo('Failed', {
            durationMs,
            errorMessage: timeoutErr.message
          });
          this.events.emit({
            type: 'run_failed',
            runId: run.id,
            timestamp: nowIso(),
            data: { code: timeoutErr.code, message: timeoutErr.message }
          });
          throw timeoutErr;
        }

        if (
          err instanceof ExecutionCancelledError ||
          rawOptions.signal?.aborted ||
          runAbortController.signal.aborted
        ) {
          const cancelErr =
            err instanceof ExecutionCancelledError ? err : new ExecutionCancelledError();
          lifecycle.transitionTo('Cancelled', {
            durationMs,
            errorMessage: cancelErr.message
          });
          this.events.emit({
            type: 'run_cancelled',
            runId: run.id,
            timestamp: nowIso(),
            data: { message: cancelErr.message }
          });
          throw cancelErr;
        }

        const errorMsg = err instanceof Error ? err.message : String(err);
        lifecycle.transitionTo('Failed', {
          durationMs,
          errorMessage: errorMsg
        });
        this.logger.error('Agent run failed', { runId: run.id, error: errorMsg });
        this.events.emit({
          type: 'run_failed',
          runId: run.id,
          timestamp: nowIso(),
          data: { message: errorMsg }
        });
        throw err;
      } finally {
        clearTimeout(timeoutTimer);
        this.activeRunControllers.delete(run.id);
      }
    } finally {
      releaseSemaphore();
    }
  }

  private buildInsufficientEvidenceMessage(
    kb: KnowledgeBase,
    lang: KnowledgeBase['language']
  ): string {
    if (lang === 'en') {
      return `Insufficient information in Knowledge Base "${kb.name}" to answer this question based on available documents.`;
    }
    return `Không tìm thấy đủ thông tin trong kho kiến thức "${kb.name}" để trả lời câu hỏi này dựa trên các tài liệu hiện có.`;
  }

  private buildLiteModeAnswer(chunks: RetrievedChunk[], lang: KnowledgeBase['language'], foundation = false): string {
    const header = foundation ? (lang === 'en' ? '### From the documents — original excerpts' : '### Theo tài liệu — trích đoạn nguyên văn') :
      lang === 'en'
        ? 'Relevant excerpts found in Knowledge Base (Lite Mode):'
        : 'Các đoạn kiến thức liên quan tìm thấy trong kho tài liệu (Lite Mode):';

    const items = chunks.map((rc, idx) => {
      const refNum = idx + 1;
      const headingLabel = rc.chunk.heading ? ` — **${rc.chunk.heading}**` : '';
      return `- **${rc.documentName}**${headingLabel}:\n  ${rc.chunk.content.trim()} [${refNum}]`;
    });

    return `${header}\n\n${items.join('\n\n')}`;
  }
}
