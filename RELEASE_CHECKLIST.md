# Local release acceptance — 2026-12-05

Scope: local release selected by the owner. No npm/GitHub/cloud publication or funding destination is configured.

## Verified locally

- pnpm verify: build/lint/typecheck pass, 19 suites / 77 tests.
- Examples: standalone SDK, custom tool and Domain Pack run successfully. Use `run pack`, not pnpm's built-in `pack` command.
- 13 package tarballs inspected; isolated installation passes native SQLite, SDK execution, citations and TypeScript declaration checks (release/manifest.json and smoke-report.json).
- Production HTTP smoke: health, frontend, /docs/, Vietnamese data guide, Domain Packs and OpenAPI pass; owned test server stopped.
- Domain Pack API lifecycle and security tested: traversal, symlink, executable/unknown paths, size/ratio/entry limits, compatibility, rollback, persistence and original export.

## Section 29 evidence

| Criterion | Evidence |
| --- | --- |
| Runtime starts | SDK examples, artifact consumer, production HTTP smoke |
| Ollama local connection | Standard benchmark modelInfo |
| KB creation | Phase1 E2E, HTTP lifecycle |
| TXT/Markdown import | Knowledge tests, HTTP and examples |
| Full-text indexing | Retrieval tests and Lite benchmark |
| Embedding/vector search | Phase2 E2E, real Standard benchmark |
| Agent creation | SDK/API lifecycle |
| Document-grounded answers | Core tests, Lite extracts, measured Standard samples |
| Inspectable citations | Citation tests/API/UI; benchmark reports verified citation count |
| KB isolation | Storage/retrieval/API security tests |
| Missing evidence response | Core/evaluation fixture |
| Out-of-domain refusal | DomainGuard tests/evaluation fixture (lexical policy limitation) |
| Conversation history | Memory and HTTP tests |
| Streaming | Provider/Core/API tests and real Standard first-token measurements |
| Cancellation | Core/tool timeout and SSE disconnect tests |
| Ollama offline handling | Provider/model-status tests |
| Offline after installation | Lite SDK/artifact examples; generation uses local Ollama |
| Installation README | README and VitePress quickstart |
| Automated tests | 77 passing tests |
| No paid features | Local adapters; no payment/key-gated functionality |

Evidence establishes implemented behaviors, not universal answer correctness. Agent validation remains conservative; deterministic evaluation is not an LLM benchmark.

## External gates still open

- Verify CI matrix on Windows/Linux/macOS, Node22/24 against the configured remote https://github.com/zinh8803/ai_agent. The unauthenticated Actions API returned404; remote run logs remain unavailable. Local Windows tests do not establish all six matrix results.
- Test Lite on an actual8GB machine and Standard on an actual16GB machine. Current host is approximately32GB; Node RSS excludes Ollama/GPU.
- Browser inspection passed for docs home, Vietnamese data guide and empty-state pack import controls. Pack lifecycle is automated through API/SDK; exhaustive browser upload/export/uninstall interaction coverage is not claimed.
- Public publication remains intentionally unperformed. Confirm scope ownership before publishing @lka packages.

Do not mark these external gates complete from local results. See benchmarks/README.md for the measured run and its limits.
