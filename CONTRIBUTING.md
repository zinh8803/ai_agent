# Contributing

Use Node >=22.13 and pnpm 11.5.1. Read AGENTS.md, handoff/CURRENT_STATE.md, DECISIONS.md, WORKLOG.md, TASKS.md, IMPLEMENTATION_PLAN.md, ARCHITECTURE.md and feature.md before changing behavior.

Install with `pnpm install`, build with `pnpm build`, and use `pnpm dev:server`/`pnpm dev:web` for development. The docs run with `pnpm docs:dev`.

Before proposing a change run `pnpm verify`. Add focused tests for new behavior and regressions. Keep TypeScript strict, Core dependent only on shared contracts, every retrieval scoped by KB, and runtime defaults local. Do not introduce orchestration frameworks, mandatory API keys or hidden downloads. Never commit real user documents, .env, local databases, tokens, model weights or generated release archives.

Describe the concrete trigger and resulting behavior, relevant test results and limits. Update handoff and TASKS when a milestone is complete. Use `pnpm exec prettier --write <changed-files>` rather than reformatting unrelated files.

Domain Pack changes require traversal/symlink/size/type/version and rollback tests. Provider changes require cancellation and thinking-filter checks. Do not use private documents in test fixtures.

The owner has selected a local release and has not supplied a GitHub URL. Remote PR/issue instructions and contributor identity links will be added once the repository is available. Contributions remain subject to the MIT license; preserve third-party/model/document license obligations.
