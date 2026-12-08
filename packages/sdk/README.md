# @lka/sdk

Composition root and standalone Node.js API for LocalKnowledge Agent.

Part of the LocalKnowledge Agent workspace, version 0.1.0, MIT licensed. Node.js >=22.13; ESM only. Public declarations are included in `dist/`. This package has not been published to npm by the local release workflow.

Use `@lka/sdk` as the application entry point. It runs without an HTTP server or browser. Runtime and source documents stay local by default; providers may change that boundary when explicitly configured.

Build from the repository root with `pnpm install` and `pnpm build`. See root README.md and apps/docs for installation, API, security, Domain Packs and known limits. Local packages are created with `pnpm release:pack`; all @lka dependencies must be available at matching versions.

## npm usage after publication

```sh
npm install @lka/sdk
```

```js
import { createLocalKnowledgeRuntime } from '@lka/sdk';
const runtime = createLocalKnowledgeRuntime({ dataDir: './knowledge-data' });
try {
  const kb = runtime.createKnowledgeBase({ name: 'Science' });
  await runtime.importDocumentBuffer({
    knowledgeBaseId: kb.id, filename: 'guide.txt',
    content: Buffer.from('Water freezes at approximately zero degrees Celsius at standard pressure.')
  });
  const agent = runtime.createAgent({ name: 'Science helper', knowledgeBaseId: kb.id, mode: 'lite' });
  const result = await runtime.ask({ agentId: agent.id, question: 'Water freezes' });
  console.log(result.answer, result.citations);
} finally {
  runtime.close();
}
```

Node.js >=22.13 and ESM imports are supported. TypeScript consumers should use NodeNext module resolution. Keep the data directory between sessions and close the runtime when finished. Lite uses local keyword retrieval. Standard generation requires a running local Ollama instance and a downloaded model.

Tiếng Việt — Ví dụ tạo kho, nhập tài liệu và hỏi đáp Lite chạy hoàn toàn cục bộ. Giữ thư mục dữ liệu để dùng lại. Đóng runtime trong `finally` để giải phóng SQLite.

Native SQLite may require Python and a C++ build toolchain if no compatible prebuild exists. Report bugs via repository Issues and vulnerabilities according to SECURITY.md.

### Closing background work / Đóng tác vụ nền

Finish outstanding SDK requests, then `await runtime.drainIndexingQueue()` before
calling `runtime.close()`. Closing during an active indexing worker throws and
keeps SQLite open so the worker can finish safely. Drain reports worker-level
repository failures; individual failed jobs remain available in the job list.

Đợi các yêu cầu SDK hoàn tất và gọi `await runtime.drainIndexingQueue()` trước
`runtime.close()`. Nếu indexing còn chạy, thao tác đóng báo lỗi và giữ SQLite mở.
