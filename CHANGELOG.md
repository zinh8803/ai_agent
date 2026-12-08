# Changelog

## 0.1.0 — 2026-12-04 (local release candidate)

- Local SQLite/Ollama runtime and CLI, isolated Knowledge Bases, 7 document formats, FTS5/vector/hybrid retrieval and indexing jobs.
- Lite/Standard/Agent modes, citations, bounded retrieval retries, tools, memory and observable runtime steps.
- Hono REST API/OpenAPI/SSE and React Playground with 7 screens, VI/EN, themes, backup/restore and API guards.
- Validated Domain Pack archives, dedicated KB/agent installation, original-archive export, rebuild/uninstall, API/CLI/UI integration.
- Standalone SDK declarations and examples, VitePress local docs, OSS guidance, CI matrix definition and inspected local package archives.
- Measured local benchmark tooling and reports with explicit hardware/memory limits.

No public npm/GitHub/site release has been performed. Hardware-specific 8/16 GB validation and remote CI results must not be inferred from local Windows checks. See RELEASE_CHECKLIST.md for exact verification status.

## Unreleased — npm readiness

- Require Node >=22.13 across publishable packages.
- Upgrade exported validation schemas to Zod4 and generate OpenAPI with Zod's native converter. SDK tool contracts remain structural parse interfaces. Consumers using exported schema internals or Zod3-specific types must migrate to Zod4. Error issue formatting follows Zod4. Partial agent/settings updates continue to preserve omitted fields.
- Refresh PDF/CSV parsing, HTTP adapter and test tooling dependencies.
- Enforce complete model-pull streams, body lifetime timeouts and existing storage symlink rejection.
- Test packaged SDK and CLI in an external consumer.

- SDK `close()` now rejects while a background indexing worker is active; await `drainIndexingQueue()` first. Detached worker repository failures are observed and logged.

- Reject cross-KB vector writes and filter inconsistent historical vector rows; recheck migrations under a write lock and close SQLite on initialization failure.

- Integrated upstream image-generation/docs changes; ComfyUI history and output schemas now use the Zod4 record signature.

- Reject existing symlinks in generated-image storage, including cleanup, and stop cancelled jobs before invoking the image provider.

- Bound custom chat stream reads/cleanup by runtime cancellation and timeout; strengthen consumer error/cancellation/native-load smoke and reject runtime/manifest version mismatches during packing.
