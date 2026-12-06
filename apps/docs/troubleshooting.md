# Troubleshooting

## Ollama offline or missing model

Start `ollama serve`, verify the configured URL, and inspect Settings → model status. Pull a model explicitly after confirming the download. Use Lite Mode without embeddings when no model is needed.

## Native SQLite installation

Use the tested Node/pnpm versions and run `pnpm install`. Workspace `allowBuilds` enables better-sqlite3 and esbuild; optional canvas compilation is disabled. If sqlite-vec cannot load, vector retrieval falls back to JS cosine. A source build of better-sqlite3 may need native build tools on unsupported Node/platform combinations.

## Empty or insufficient answers

Confirm the correct KB/agent, document status Ready and useful text extraction. PDF support requires a text layer; OCR is not included. Lite Mode matches keywords. Agent Mode may reject paraphrases because its conservative validator checks direct extracts rather than semantic entailment.

## Changed embedding model

Rebuild the KB vectors with the new model. Vectors from different model versions cannot be mixed. Reindex failures appear in job status; do not assume a queued job succeeded.

## Domain Pack rejected

Use `pnpm lka pack validate <archive>`. The manifest must be at ZIP root; omit an enclosing folder. Check SemVer compatibility, supported formats, safe paths, case collisions and expansion limits. Already installed IDs cannot be overwritten; export/uninstall before replacement.

## Port, Origin or token errors

Check LKA_SERVER_PORT and LKA_ALLOWED_ORIGINS, including scheme and port. Update the development Vite proxy if the API port changes. Enter the configured bearer token in Settings. The application does not automatically read .env files.

## Documentation unavailable

Run `pnpm build` to build both web and docs. Production serves docs at `/docs/`; development documentation can run separately with `pnpm docs:dev`.

## Answer replaced by source excerpts
When Require Citations is enabled, the final answer must have valid citations tied to unchanged stored source text. Missing/invalid citations trigger explicitly labeled original excerpts instead of keeping an unsupported generated answer. If no valid sources remain, the runtime reports insufficient evidence. This does not prove every claim in a normally cited answer; inspect the sources.

Streaming text is a draft until the final result. A truncated model stream or output-token exhaustion is an error, not a completed answer. The UI retains an interrupted draft only in the current view. CLI prints the final result again if validation changed the draft.

Run `pnpm evaluate:accuracy` for a small repeatable local evaluation with qwen2.5:3b already installed. See benchmarks/accuracy-local.json for outcomes, fallback counts and limitations.
