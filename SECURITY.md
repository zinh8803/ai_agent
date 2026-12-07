# Security

The 0.1.x local release is the currently maintained line. No public security contact or repository has been configured yet. Arrange a private maintainer channel before sending sensitive vulnerability details; do not publish credentials, personal documents or a working exploit against a deployed instance. There is no guaranteed response SLA for this local release.

## Boundaries

The image feature sends only explicit text prompts/options to local ComfyUI, never automatically attaching documents or chat history. It accepts only an app-owned graph of built-in SD checkpoint nodes. Loopback URL validation, redirect rejection, bounded responses, job-specific filenames, PNG signature/dimension checks and existing API token/Origin rules apply. ComfyUI/custom nodes remain trusted local software. Generated files and metadata are not encrypted; PNG metadata can include prompts. Gallery deletion leaves ComfyUI output/history and backups intact. Stop-waiting attempts per-job cancellation, never global interruption; older engines can continue computing. See the local image-generation guide for setup and storage limits.

Default HTTP binding is 127.0.0.1. Host/Origin allowlists, Fetch Metadata checks, request limits and optional bearer auth protect a single-user runtime; they are not tenant isolation or a general internet hosting security model. LAN binding requires a token of at least 24 characters. Use protected transport outside trusted local networks. Anyone with this token has runtime-wide access, including all KBs, conversations, run history and backups. For independent clients, use separate runtime processes/data directories and access controls; do not share one token/runtime as a customer service.

Built-in chat and embedding providers accept only HTTP(S) loopback URLs (127.0.0.1, localhost or [::1]), without credentials, paths, queries or fragments. localhost is normalized to 127.0.0.1 to avoid DNS resolution. Both providers and the browser API client reject redirects, including 307/308 POST forwarding. Existing remote Ollama configurations now fail validation/startup; move Ollama onto the runtime machine. Custom SDK providers/fetch implementations and the local Ollama service itself remain trusted code and can bypass this boundary. This does not prevent a local proxy or a cloud-backed model inside Ollama from forwarding data; use local models and an OS outbound firewall when strict offline operation is required.

## Import and question privacy review (2026-12-07)

Reviewed local MR snapshot `origin/main` (e624d46) to `codex/development` (7a81369), focusing on import SSE, source/quality inspection, retrieval and chat. This is a code review with regression tests, not evidence of a past breach or a packet capture of the user's machine.

- Import stores the source file and extracted text/chunks locally; enabled vector indexing sends text batches to the configured embedding provider. Chat sends the question, bounded history and selected source chunks to the chat provider. Before this hardening, an arbitrary Ollama URL or HTTP redirect could move these payloads outside the machine.
- New import SSE previously returned raw unexpected exception messages (potential parser text/filesystem paths); it now returns a generic error for unexpected failures. Regular upload responses now omit storagePath, matching document read/list routes.
- Cross-origin browser requests without Origin are rejected when Fetch Metadata identifies cross-site/same-site access. Existing exact Origin/Host validation and token checks remain. Non-browser local programs can omit or forge these headers; they are not authentication.
- Existing KB isolation tests cover source/quality inspection and retrieval. KB IDs organize data inside one trusted runtime; they do not authorize individual customers. Old conversation history may retain excerpts from an agent's former KB.
- Documents, questions, answers, run details and backups persist without application-level encryption. Deleting a source does not guarantee removal of its quoted text from old conversations or backups. Protect filesystem permissions, disk encryption and backup access. Markdown sanitization/remote-image suppression reduce active-content risks; a user-clicked external link can still transmit information embedded in its URL.

Regression coverage includes rejected remote settings/providers, real loopback HTTP redirects with zero requests received at the redirect destination for chat/stream/embedding, originless cross-site reads/uploads, upload metadata and SSE error redaction, plus existing upload/path/XSS/KB-isolation tests. No private user document is sent to an external test service.

Source documents and model output are untrusted. Retrieval is KB-scoped, sources are delimited in prompts, citations are verified, Markdown is sanitized, remote images suppressed and thinking blocks filtered. These do not guarantee semantic correctness or eliminate prompt injection.

Domain Packs reject unsafe paths, links, executables, unknown policies and incompatible versions. Limits: 50 MiB archive, 100 MiB expanded, 20 MiB/file, 512 entries, compression ratio 200. Actual streamed bytes are checked. DOCX archives receive expansion checks too. No archive-provided script is executed. Pack instructions/policies remain configuration the importer should trust or review.

Backup protects SQLite, including original installed pack archives; it omits uploaded source files. Stop clients and copy the entire data directory for full recovery. Protect data/backup directory permissions. Close all clients before restoring snapshots.

## Release checks

Run `pnpm verify`, inspect `pnpm release:pack`, and run the CI matrix before public publication. Dependencies include native parsers; review dependency updates and advisories regularly. A local successful test run is not a penetration test or a guarantee that upstream dependencies have no vulnerabilities.
