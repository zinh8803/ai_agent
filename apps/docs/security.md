# Security model

Local-first means runtime data stays on the configured machine by default. Model downloads explicitly contact Ollama's registry after consent. A custom provider or nonlocal Ollama URL changes that trust boundary.

The server binds loopback, validates Host/Origin, limits uploads and optionally requires a bearer token. For LAN use, configure exact origins, use a strong token, and protect transport on untrusted networks. Browser tokens live in sessionStorage. Do not treat this as a multi-tenant service.

Retrieval is scoped by Knowledge Base. Source content is untrusted data in prompts; citations are checked against retrieved/database chunks. Markdown is sanitized, external images are suppressed, and model thinking blocks are filtered. These measures reduce risk; they do not guarantee that generated prose is true.

Domain Packs enforce path/type/size/version checks and never run scripts. Pack instructions are configuration chosen by the importing user, so review the author's trustworthiness. Delete/uninstall operations can remove associated histories.

Back up the whole data directory while clients are stopped. SQLite-only snapshots omit source files. Database files and backups may contain sensitive material; protect their filesystem permissions.

For vulnerability reports, see repository `SECURITY.md`. A private reporting address is not yet configured for this local release. Do not post private documents, bearer tokens or exploit details publicly; arrange a private maintainer channel before sharing sensitive evidence.
