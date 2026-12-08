# @zinh8803/knowledge

LocalKnowledge Agent knowledge implementation package.

Part of the LocalKnowledge Agent workspace, version 0.2.0, MIT licensed. Node.js >=22.13; ESM only. Public declarations are included in `dist/`. This package has not been published to npm by the local release workflow.

Use `@zinh8803/sdk` as the application entry point. It runs without an HTTP server or browser. Runtime and source documents stay local by default; providers may change that boundary when explicitly configured.

Build from the repository root with `pnpm install` and `pnpm build`. See root README.md and apps/docs for installation, API, security, Domain Packs and known limits. Local packages are created with `pnpm release:pack`; all @zinh8803 dependencies must be available at matching versions.

### Closing background work / Đóng tác vụ nền

Finish outstanding SDK requests, then `await runtime.drainIndexingQueue()` before
calling `runtime.close()`. Closing during an active indexing worker throws and
keeps SQLite open so the worker can finish safely. Drain reports worker-level
repository failures; individual failed jobs remain available in the job list.

Đợi các yêu cầu SDK hoàn tất và gọi `await runtime.drainIndexingQueue()` trước
`runtime.close()`. Nếu indexing còn chạy, thao tác đóng báo lỗi và giữ SQLite mở.
