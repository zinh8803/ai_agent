# Security model

Built-in chat and embedding providers accept loopback Ollama URLs only (127.0.0.1, localhost or [::1]); remote URLs and redirects are rejected. Import may send document text to local embedding, while questions, selected excerpts and bounded history go to local chat. Model downloads contact the registry after consent. Custom SDK providers and the local Ollama service remain trusted: use local models, not a cloud-backed model/proxy, for offline privacy.

The server binds loopback, validates Host/Origin and browser Fetch Metadata, limits uploads and optionally requires a bearer token. For LAN use, configure exact origins, use a strong token, and protect transport on untrusted networks. Browser tokens live in sessionStorage. One token grants access to all KBs, conversations and backups. Independent customers need separate runtimes/data directories and access controls; this is not a multi-tenant service.

Data is stored without application-level encryption. Source deletion does not erase excerpts already saved in conversations or backups. Protect disk/backup access. External links are not loaded automatically, but clicking a link can send information present in its URL.

Retrieval is scoped by Knowledge Base. Source content is untrusted data in prompts; citations are checked against retrieved/database chunks. Markdown is sanitized, external images are suppressed, and model thinking blocks are filtered. These measures reduce risk; they do not guarantee that generated prose is true.

Domain Packs enforce path/type/size/version checks and never run scripts. Pack instructions are configuration chosen by the importing user, so review the author's trustworthiness. Delete/uninstall operations can remove associated histories.

Back up the whole data directory while clients are stopped. SQLite-only snapshots omit source files. Database files and backups may contain sensitive material; protect their filesystem permissions.

For vulnerability reports, see repository `SECURITY.md`. A private reporting address is not yet configured for this local release. Do not post private documents, bearer tokens or exploit details publicly; arrange a private maintainer channel before sharing sensitive evidence.
