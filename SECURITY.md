# Security

The 0.1.x local release is the currently maintained line. No public security contact or repository has been configured yet. Arrange a private maintainer channel before sending sensitive vulnerability details; do not publish credentials, personal documents or a working exploit against a deployed instance. There is no guaranteed response SLA for this local release.

## Boundaries

Default HTTP binding is 127.0.0.1. Host/Origin allowlists, request limits and optional bearer auth protect a single-user runtime; they are not tenant isolation or a general internet hosting security model. LAN binding requires a token of at least 24 characters. Use protected transport outside trusted local networks. Custom providers and nonlocal Ollama URLs can send data elsewhere when explicitly configured.

Source documents and model output are untrusted. Retrieval is KB-scoped, sources are delimited in prompts, citations are verified, Markdown is sanitized, remote images suppressed and thinking blocks filtered. These do not guarantee semantic correctness or eliminate prompt injection.

Domain Packs reject unsafe paths, links, executables, unknown policies and incompatible versions. Limits: 50 MiB archive, 100 MiB expanded, 20 MiB/file, 512 entries, compression ratio 200. Actual streamed bytes are checked. DOCX archives receive expansion checks too. No archive-provided script is executed. Pack instructions/policies remain configuration the importer should trust or review.

Backup protects SQLite, including original installed pack archives; it omits uploaded source files. Stop clients and copy the entire data directory for full recovery. Protect data/backup directory permissions. Close all clients before restoring snapshots.

## Release checks

Run `pnpm verify`, inspect `pnpm release:pack`, and run the CI matrix before public publication. Dependencies include native parsers; review dependency updates and advisories regularly. A local successful test run is not a penetration test or a guarantee that upstream dependencies have no vulnerabilities.
