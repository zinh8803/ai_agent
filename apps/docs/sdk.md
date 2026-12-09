# Developer SDK

The SDK runs in Node.js without an HTTP server or Web UI. Local release tarballs are produced by `pnpm release:pack`; packages have not been published to a registry. Workspace examples are typechecked against the public declarations.

```ts
import { createLocalKnowledgeRuntime } from '@zinh8803/sdk';

const runtime = createLocalKnowledgeRuntime({ dataDir: './my-data' });
try {
  const kb = runtime.createKnowledgeBase({ name: 'Manual' });
  await runtime.importDocumentBuffer({
    knowledgeBaseId: kb.id, filename: 'guide.txt',
    content: Buffer.from('The runtime port is 4317.')
  });
  const agent = runtime.createAgent({ name: 'Guide', knowledgeBaseId: kb.id, mode: 'lite' });
  const controller = new AbortController();
  const unsubscribe = runtime.subscribeEvents(event => console.log(event.type));
  const result = await runtime.ask({
    agentId: agent.id, question: 'runtime port', signal: controller.signal,
    onToken: token => process.stdout.write(token)
  });
  unsubscribe();
  console.log(result.citations);
} finally { runtime.close(); }
```

`ask({ onToken })` is the streaming API. Its promise resolves to the authoritative final answer, citations and run metadata. Pass an AbortSignal or call `cancelRun(runId)`; wait for active work before `close()`. Agent Mode buffers tokens until validation completes.

## Providers and tools

Inject a `ChatProvider` and/or `EmbeddingProvider` through runtime configuration. All contracts are exported from `@zinh8803/sdk`. Implement the required status/list/pull/generate/stream methods for a chat adapter; honor AbortSignal and the explicit consent flag on downloads. Configuration is constructor injection, not a global provider registry.

Register a typed tool using `runtime.tools.register({ name, description, inputSchema, outputSchema, permission: 'read', timeoutMs, execute })`. Add its name to `agent.enabledTools`, then pass `toolCalls: [{ name, input }]` to an Agent Mode `ask`. Tools cannot bypass KB scoping. Arbitrary tool text is not automatically trusted citation evidence.

## Domain Packs and memory

`runtime.domainPacks.import(bytes, options)`, `.list()`, `.get(id)`, `.export(id)`, `.rebuild(id, signal)` and `.uninstall(id)` manage packs. `validateDomainPack(bytes)` validates without installing; `createDomainPackFromDirectory(path)` creates a checked archive from a local folder. Duplicate pack IDs are rejected; export/uninstall before replacing a version.

Use `runtime.memory.window`, `.rename`, `.delete`, `.export`, and `runtime.regenerate(conversationId, agentId, signal)`. Regeneration retains previous answers and appends a new assistant version without duplicating the question.

Run `pnpm --filter @zinh8803/examples sdk`, `run tool`, or `run pack` for complete runnable examples. SDK/pack examples use disposable temp directories and clean up only their own data.
