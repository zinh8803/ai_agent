# REST API

The default base is `http://127.0.0.1:4317/api`. The running server exposes `/api/openapi.json`. JSON errors use `{ "error": { "code": "...", "message": "..." } }` and optional details/guidance.

| Group | Routes and behavior |
| --- | --- |
| System | GET health, system/info, system/settings; PATCH settings; POST system/backup and system/restore; GET system/backups |
| Models | GET models and models/status; POST models/test and models/pull |
| Knowledge Bases | GET/POST knowledge-bases; GET/PATCH/DELETE knowledge-bases/:id; POST :id/search and :id/rebuild-vectors; GET :id/jobs |
| Documents | GET/POST knowledge-bases/:id/documents; GET/DELETE documents/:id; GET :id/chunks; POST :id/reindex |
| Agents | GET/POST agents; GET/PATCH/DELETE agents/:id; POST :id/ask and :id/stream |
| Conversations | GET/POST conversations; GET/PATCH/DELETE conversations/:id; GET :id/messages and :id/export; POST :id/regenerate |
| Runtime | GET runs, runs/:id and :id/steps; POST :id/cancel |
| Domain Packs | GET domain-packs; POST domain-packs/import; GET domain-packs/:id and :id/export; POST :id/rebuild; DELETE :id |

All document-specific routes require `?knowledgeBaseId=<id>`. A foreign-KB document returns 404. Uploads use multipart field `file`; all request bodies are capped at 50 MiB. Domain Pack imports accept a ZIP in the same field and return the installed record. Pack export returns `application/zip`; list returns `{ supported: true, items: [...] }`.

## Streaming

POST `/agents/:id/stream` with `{ "question": "...", "conversationId": "optional" }`. SSE events: `token` carries `{ token }`; `result` carries the final AskResult; `error` carries a message/code. Treat `result.answer` as authoritative. Disconnect aborts execution.

POST `/models/pull` requires `{ "model": "bge-m3", "confirmed": true }`. SSE events are `progress`, `done`, `error`. A missing or false consent flag returns 400. Reindex/rebuild-vector jobs return 202; poll KB jobs for status.

## Access

Loopback is the default. Host and Origin allowlists are enforced. When configured, send `Authorization: Bearer <token>`. LAN bind requires a token of at least 24 characters and explicit trusted origins. This is a single-user runtime, not tenant/role-based authorization.
