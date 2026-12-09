# Architecture

The dependency graph is a DAG. `@zinh8803/shared` defines contracts; `@zinh8803/core` depends only on those contracts. `@zinh8803/sdk` composes concrete providers, storage, retrieval and services. Hono and React are optional adapters, not dependencies of the SDK.

| Layer | Packages |
| --- | --- |
| Contracts | shared |
| Execution | core, domain, validation, tools, memory |
| Knowledge | knowledge, retrieval, citations |
| Infrastructure | storage, providers |
| Composition and adapters | sdk, cli, apps/server, apps/web |

SQLite uses WAL, foreign keys, FTS5 and sqlite-vec when available (JS cosine fallback otherwise). Document/chunk retrieval is scoped by Knowledge Base. Embeddings are scoped by model; a model change requires a rebuild.

Lite Mode is extractive search. Standard Mode streams local model output. Agent Mode uses a bounded retrieval loop and buffers generation until evidence checks complete. Default validation checks direct extracts, citations and simple numeric conflicts; it does not prove semantic entailment for paraphrases or translations.

Tool calling uses explicit caller plans, capped at five, rather than native model-selected calls. Conversation summaries are bounded recent-history extracts. These limits are deliberate and are not claims of general autonomous reasoning.

Domain Pack parsing lives in `@zinh8803/domain`; persisted metadata/archive storage lives in `@zinh8803/storage`; installation orchestration lives in the SDK. Each install creates a dedicated KB/agent and rolls back failed imports. Archives are not extracted to arbitrary filesystem paths.
