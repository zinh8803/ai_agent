# Domain Packs

A pack is a ZIP with `manifest.json` at its root. It contains instructions, a knowledge directory, a license, and optional glossary/policy files. The included example is in `domain-packs/example/`.

```json
{
  "id": "local-runtime-guide",
  "name": "Local Runtime Guide",
  "version": "1.0.0",
  "description": "A local knowledge guide",
  "author": "LocalKnowledge Agent contributors",
  "license": "MIT",
  "supportedLanguages": ["vi", "en"],
  "runtimeCompatibility": "^0.1.0",
  "knowledgeDirectory": "knowledge",
  "instructionsPath": "instructions.md",
  "defaultPolicies": { "mode": "lite", "strictDomainMode": true, "requireCitations": true }
}
```

The manifest is strict: unknown keys are rejected. Version and runtime compatibility use SemVer. `policies.json` can override permitted agent policies; it cannot contain shell commands, arbitrary endpoints or unknown tools. `glossary.json` is an array of `{ "term": "...", "definition": "..." }` and is indexed under a Glossary heading.

Import in the Knowledge Base screen, via CLI, or through the SDK. Every install creates its own library and agent. A failure removes partial imports. Import never downloads a model. The default mode is Lite unless pack policies choose otherwise; choose a locally available chat model when using generation.

Export returns the original validated distribution. It excludes edits to the installed KB and personal conversations. Rebuild reindexes the owned KB; uninstall deletes it and associated agents/history. An already installed pack ID cannot silently upgrade or overwrite user data.

## Archive limits

50 MiB compressed, 100 MiB expanded, 20 MiB per file, 512 entries, maximum compression ratio 200. Streaming byte counts are checked against declared sizes. Absolute/parent/backslash/drive/ADS paths, reserved Windows device names, duplicate case-insensitive paths, symlinks, special files and encrypted ZIPs are rejected. DOCX receives an additional ZIP expansion check.

Knowledge files allow TXT, Markdown, PDF, DOCX, JSON, CSV and HTML. Executables and files outside the declared knowledge directory or allowed metadata are rejected. The importer treats document content as data and never executes it. Install only packs whose instructions/policies you trust.
